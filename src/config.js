const path = require('node:path');

const TEMP_DIR = path.resolve(__dirname, '..', 'temp');

const QUALITIES = [
  { id: 'best', label: 'Melhor disponível', description: 'Maior resolução disponível', height: null, emoji: '✨' },
  { id: '1080p', label: '1080p (Full HD)', description: 'Alta definição (pode ser pesado)', height: 1080, emoji: '🎞️' },
  { id: '720p', label: '720p (HD)', description: 'Equilíbrio ideal para Discord', height: 720, emoji: '📺' },
  { id: '480p', label: '480p (SD)', description: 'Mais leve, ideal para vídeos longos', height: 480, emoji: '📱' },
  { id: '360p', label: '360p (Compacto)', description: 'Bem leve para caber no limite', height: 360, emoji: '📦' },
  { id: 'audio', label: 'Somente áudio', description: 'Extrai apenas o áudio do vídeo', height: null, emoji: '🎵' },
];

const FORMATS = [
  { id: 'mp4', label: 'MP4 (Vídeo)', description: 'Melhor compatibilidade no Discord', type: 'video', emoji: '🎬' },
  { id: 'mkv', label: 'MKV (Vídeo)', description: 'Contêiner flexível de vídeo', type: 'video', emoji: '📹' },
  { id: 'webm', label: 'WEBM (Vídeo)', description: 'Formato leve para web', type: 'video', emoji: '🌐' },
  { id: 'mp3', label: 'MP3 (Áudio)', description: 'Áudio compatível em todo lugar', type: 'audio', emoji: '🎧' },
  { id: 'm4a', label: 'M4A (Áudio)', description: 'Boa qualidade com tamanho menor', type: 'audio', emoji: '🔊' },
];

const QUALITY_MAP = new Map(QUALITIES.map((q) => [q.id, q]));
const FORMAT_MAP = new Map(FORMATS.map((f) => [f.id, f]));

function getGuildMaxBytes(guild) {
  const envMb = Number(process.env.MAX_FILE_SIZE_MB);
  if (Number.isFinite(envMb) && envMb > 0) {
    return Math.floor(envMb * 1024 * 1024);
  }

  // Limites padrão de upload do Discord por nível de Boost do servidor
  const tier = guild?.premiumTier ?? 0;
  let mb = 10;
  if (tier === 2) mb = 50;
  if (tier === 3) mb = 100;

  // Margem de segurança de ~200 KB para headers da requisição
  return mb * 1024 * 1024 - 200 * 1024;
}

function getDefaultQuality() {
  const val = (process.env.DEFAULT_QUALITY || '720p').toLowerCase();
  return QUALITY_MAP.has(val) ? val : '720p';
}

function getDefaultFormat() {
  const val = (process.env.DEFAULT_FORMAT || 'mp4').toLowerCase();
  return FORMAT_MAP.has(val) ? val : 'mp4';
}

function normalizeSelection(qualityId, formatId) {
  let quality = QUALITY_MAP.has(qualityId) ? qualityId : getDefaultQuality();
  let format = FORMAT_MAP.has(formatId) ? formatId : getDefaultFormat();

  const fmtObj = FORMAT_MAP.get(format);
  if (quality === 'audio' && fmtObj.type !== 'audio') {
    format = 'mp3';
  } else if (fmtObj.type === 'audio' && quality !== 'audio') {
    quality = 'audio';
  }

  return { quality, format };
}

module.exports = {
  TEMP_DIR,
  QUALITIES,
  FORMATS,
  QUALITY_MAP,
  FORMAT_MAP,
  DOWNLOAD_TIMEOUT_MS: Number(process.env.DOWNLOAD_TIMEOUT_MS) || 180000,
  USER_COOLDOWN_MS: Number(process.env.USER_COOLDOWN_MS) || 5000,
  SUPPRESS_ORIGINAL_EMBED: String(process.env.SUPPRESS_ORIGINAL_EMBED).toLowerCase() === 'true',
  YTDLP_PATH: process.env.YTDLP_PATH || 'yt-dlp',
  FFMPEG_PATH: process.env.FFMPEG_PATH || 'ffmpeg',
  COOKIES_FILE: process.env.COOKIES_FILE || '',
  getGuildMaxBytes,
  getDefaultQuality,
  getDefaultFormat,
  normalizeSelection,
};
