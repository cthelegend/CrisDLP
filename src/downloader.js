const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFile } = require('node:child_process');
const {
  TEMP_DIR,
  QUALITY_MAP,
  FORMAT_MAP,
  DOWNLOAD_TIMEOUT_MS,
  YTDLP_PATH,
  FFMPEG_PATH,
  COOKIES_FILE,
  normalizeSelection,
} = require('./config');

function ensureTempDir() {
  fs.mkdirSync(TEMP_DIR, { recursive: true });
}

function cleanupTempDir() {
  if (!fs.existsSync(TEMP_DIR)) return;
  for (const entry of fs.readdirSync(TEMP_DIR)) {
    const fullPath = path.join(TEMP_DIR, entry);
    try {
      fs.rmSync(fullPath, { recursive: true, force: true });
    } catch {
      // ignora arquivos em uso
    }
  }
}

function runProcess(binary, args, timeoutMs = DOWNLOAD_TIMEOUT_MS) {
  return new Promise((resolve, reject) => {
    execFile(
      binary,
      args,
      {
        timeout: timeoutMs,
        maxBuffer: 25 * 1024 * 1024,
        windowsHide: true,
      },
      (error, stdout, stderr) => {
        if (error) {
          error.stdout = stdout;
          error.stderr = stderr;
          return reject(error);
        }
        resolve({ stdout, stderr });
      }
    );
  });
}

function getBaseYtDlpArgs() {
  const args = [
    '--no-playlist',
    '--no-warnings',
    '--no-progress',
    '--no-part',
  ];

  if (COOKIES_FILE && fs.existsSync(COOKIES_FILE)) {
    args.push('--cookies', path.resolve(COOKIES_FILE));
  }

  // Se FFMPEG_PATH for um caminho completo, informa o diretório ao yt-dlp
  if (FFMPEG_PATH && path.isAbsolute(FFMPEG_PATH)) {
    args.push('--ffmpeg-location', path.dirname(FFMPEG_PATH));
  }

  return args;
}

function buildFormatArgs(qualityId, formatId) {
  const { quality, format } = normalizeSelection(qualityId, formatId);
  const fmt = FORMAT_MAP.get(format);
  const qual = QUALITY_MAP.get(quality);

  if (fmt.type === 'audio' || quality === 'audio') {
    return {
      quality,
      format,
      isAudio: true,
      args: [
        '-f', 'bestaudio/best',
        '-x',
        '--audio-format', format,
        '--audio-quality', '0',
      ],
    };
  }

  const height = qual?.height;
  const formatSelector = height
    ? `bestvideo[height<=${height}]+bestaudio/best[height<=${height}]/best`
    : 'bestvideo+bestaudio/best';

  const sortParts = [];
  if (height) sortParts.push(`res:${height}`);
  if (format === 'mp4') {
    sortParts.push('vcodec:h264', 'acodec:aac', 'ext:mp4:m4a');
  }

  const args = ['-f', formatSelector];
  if (sortParts.length > 0) {
    args.push('-S', sortParts.join(','));
  }
  args.push('--merge-output-format', format);

  return {
    quality,
    format,
    isAudio: false,
    args,
  };
}

function humanSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDuration(seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) return null;
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${m}:${String(s).padStart(2, '0')}`;
}

function mapYtDlpError(err) {
  const text = `${err?.stderr || ''}\n${err?.message || ''}`.toLowerCase();

  if (err?.code === 'ENOENT') {
    return 'O `yt-dlp` não foi encontrado no sistema. Instale o yt-dlp ou configure `YTDLP_PATH` no `.env`.';
  }
  if (err?.killed || text.includes('timed out')) {
    return 'O download demorou demais e foi cancelado (timeout). Tente uma qualidade menor.';
  }
  if (text.includes('private') || text.includes('login required') || text.includes('sign in')) {
    return 'Este conteúdo é privado ou exige login. Se quiser baixar desse tipo de link, configure `COOKIES_FILE` no `.env`.';
  }
  if (text.includes('unsupported url')) {
    return 'Esse link ainda não é suportado pelo yt-dlp.';
  }
  if (text.includes('video unavailable') || text.includes('not found') || text.includes('404')) {
    return 'O vídeo está indisponível, foi removido ou o link está incorreto.';
  }
  if (text.includes('ffmpeg is not installed') || text.includes('ffprobe')) {
    return 'O `ffmpeg` não foi encontrado para converter/juntar áudio e vídeo.';
  }

  const firstUsefulLine = (err?.stderr || err?.message || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .find((l) => l.startsWith('ERROR:'));

  if (firstUsefulLine) {
    return `Erro ao baixar: ${firstUsefulLine.replace(/^ERROR:\s*/i, '').slice(0, 280)}`;
  }

  return 'Não foi possível baixar essa mídia. Verifique se o link é público e tente novamente.';
}

async function fetchMetadata(url) {
  const args = [
    ...getBaseYtDlpArgs(),
    '--dump-single-json',
    '--skip-download',
    url,
  ];

  const { stdout } = await runProcess(YTDLP_PATH, args, 45000);
  const data = JSON.parse(stdout);
  return {
    title: data.title || 'Mídia sem título',
    uploader: data.uploader || data.channel || null,
    duration: typeof data.duration === 'number' ? data.duration : null,
    extractor: data.extractor_key || data.extractor || 'Desconhecido',
    thumbnail: data.thumbnail || null,
  };
}

async function compressVideoToFit(inputPath, outputPath, durationSec, maxBytes) {
  if (!durationSec || durationSec <= 0) {
    throw new Error('Não foi possível calcular a duração para comprimir o vídeo.');
  }

  // Reserva ~8% de margem para overhead do contêiner e variação de bitrate
  const safeTargetBytes = maxBytes * 0.92;
  const totalBitrateBps = (safeTargetBytes * 8) / durationSec;
  const audioBitrateKbps = totalBitrateBps < 300_000 ? 48 : 96;
  const videoBitrateKbps = Math.floor(totalBitrateBps / 1000) - audioBitrateKbps;

  if (videoBitrateKbps < 80) {
    throw new Error('O vídeo é muito longo para ser comprimido dentro do limite do servidor.');
  }

  const args = [
    '-y',
    '-i', inputPath,
    '-c:v', 'libx264',
    '-preset', 'fast',
    '-b:v', `${videoBitrateKbps}k`,
    '-maxrate', `${Math.floor(videoBitrateKbps * 1.15)}k`,
    '-bufsize', `${videoBitrateKbps * 2}k`,
    '-pix_fmt', 'yuv420p',
    '-c:a', 'aac',
    '-b:a', `${audioBitrateKbps}k`,
    '-movflags', '+faststart',
    outputPath,
  ];

  await runProcess(FFMPEG_PATH, args, DOWNLOAD_TIMEOUT_MS);
}

function findDownloadedFile(jobPrefix) {
  const files = fs.readdirSync(TEMP_DIR)
    .filter((name) => name.startsWith(jobPrefix))
    .map((name) => {
      const fullPath = path.join(TEMP_DIR, name);
      return { name, fullPath, stat: fs.statSync(fullPath) };
    })
    .filter((entry) => entry.stat.isFile())
    .sort((a, b) => b.stat.size - a.stat.size);

  return files[0]?.fullPath || null;
}

function sanitizeFileName(rawTitle, ext) {
  const base = (rawTitle || 'video')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9 _-]+/g, '')
    .trim()
    .replace(/\s+/g, '_')
    .slice(0, 60);

  return `${base || 'media'}.${ext}`;
}

async function downloadMedia({ url, quality, format, maxBytes, onStatus }) {
  ensureTempDir();
  const jobId = crypto.randomBytes(6).toString('hex');
  const jobPrefix = `job_${jobId}`;
  const outTemplate = path.join(TEMP_DIR, `${jobPrefix}.%(ext)s`);
  const filesToClean = [];

  const selection = buildFormatArgs(quality, format);

  try {
    let metadata = null;
    try {
      metadata = await fetchMetadata(url);
    } catch {
      // Segue mesmo se metadados falharem; o download principal mostrará o erro real se houver
    }

    if (onStatus) {
      const titleInfo = metadata?.title ? `\n**${metadata.title.slice(0, 80)}**` : '';
      await onStatus(`⏳ Baixando em **${selection.quality.toUpperCase()} / ${selection.format.toUpperCase()}**...${titleInfo}`);
    }

    const args = [
      ...getBaseYtDlpArgs(),
      ...selection.args,
      '-o', outTemplate,
      url,
    ];

    try {
      await runProcess(YTDLP_PATH, args, DOWNLOAD_TIMEOUT_MS);
    } catch (err) {
      throw new Error(mapYtDlpError(err));
    }

    let filePath = findDownloadedFile(jobPrefix);
    if (!filePath) {
      throw new Error('O download terminou, mas nenhum arquivo de mídia foi gerado.');
    }
    filesToClean.push(filePath);

    let fileSize = fs.statSync(filePath).size;
    let compressed = false;
    let finalExt = path.extname(filePath).replace('.', '').toLowerCase() || selection.format;

    if (fileSize > maxBytes && !selection.isAudio && metadata?.duration) {
      if (onStatus) {
        await onStatus(
          `🗜️ O arquivo ficou com **${humanSize(fileSize)}** (limite: **${humanSize(maxBytes)}**). Comprimindo automaticamente para caber no Discord...`
        );
      }

      const compressedPath = path.join(TEMP_DIR, `${jobPrefix}_compressed.mp4`);
      filesToClean.push(compressedPath);
      await compressVideoToFit(filePath, compressedPath, metadata.duration, maxBytes);

      const compressedSize = fs.statSync(compressedPath).size;
      if (compressedSize <= maxBytes) {
        filePath = compressedPath;
        fileSize = compressedSize;
        compressed = true;
        finalExt = 'mp4';
      } else {
        throw new Error(
          `Mesmo comprimido, o arquivo ficou com **${humanSize(compressedSize)}**, acima do limite de **${humanSize(maxBytes)}** deste servidor. Tente uma qualidade menor (480p/360p) ou somente áudio.`
        );
      }
    } else if (fileSize > maxBytes) {
      throw new Error(
        `O arquivo ficou com **${humanSize(fileSize)}**, acima do limite de **${humanSize(maxBytes)}** deste servidor. Tente uma qualidade menor (480p/360p) ou somente áudio.`
      );
    }

    const attachmentName = sanitizeFileName(metadata?.title, finalExt);

    return {
      filePath,
      attachmentName,
      fileSize,
      compressed,
      quality: selection.quality,
      format: finalExt,
      isAudio: selection.isAudio,
      metadata,
      cleanup: () => {
        for (const f of filesToClean) {
          try {
            if (fs.existsSync(f)) fs.unlinkSync(f);
          } catch {
            // ignora erro de limpeza
          }
        }
      },
    };
  } catch (error) {
    for (const f of filesToClean) {
      try {
        if (fs.existsSync(f)) fs.unlinkSync(f);
      } catch {
        // ignora
      }
    }
    throw error;
  }
}

module.exports = {
  ensureTempDir,
  cleanupTempDir,
  downloadMedia,
  humanSize,
  formatDuration,
};
