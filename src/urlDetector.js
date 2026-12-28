const SUPPORTED_PLATFORMS = [
  { name: 'TikTok', hosts: ['tiktok.com', 'vm.tiktok.com', 'vt.tiktok.com'] },
  { name: 'Twitter / X', hosts: ['twitter.com', 'x.com', 'vxtwitter.com', 'fxtwitter.com', 'fixupx.com'] },
  { name: 'Instagram', hosts: ['instagram.com', 'ddinstagram.com', 'instagramez.com'] },
  { name: 'YouTube', hosts: ['youtube.com', 'youtu.be', 'music.youtube.com'] },
  { name: 'Reddit', hosts: ['reddit.com', 'v.redd.it', 'rxddit.com', 'old.reddit.com'] },
  { name: 'Facebook', hosts: ['facebook.com', 'fb.watch', 'fb.com'] },
  { name: 'Threads', hosts: ['threads.net', 'threads.com'] },
  { name: 'Pinterest', hosts: ['pinterest.com', 'pin.it', 'br.pinterest.com'] },
  { name: 'Twitch', hosts: ['twitch.tv', 'clips.twitch.tv'] },
  { name: 'Kwai', hosts: ['kwai.com', 's.kw.ai', 'kwai-video.com'] },
  { name: 'Bluesky', hosts: ['bsky.app'] },
  { name: 'Vimeo', hosts: ['vimeo.com'] },
  { name: 'SoundCloud', hosts: ['soundcloud.com'] },
  { name: 'Bilibili', hosts: ['bilibili.com', 'b23.tv'] },
  { name: 'Dailymotion', hosts: ['dailymotion.com', 'dai.ly'] },
  { name: 'Streamable', hosts: ['streamable.com'] },
];

const URL_REGEX = /https?:\/\/[^\s<>()]+/gi;

function isValidHttpUrl(raw) {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function normalizeUrl(raw) {
  // Remove pontuação comum no final de frases
  const cleaned = raw.replace(/[.,;!?]+$/g, '');
  if (!isValidHttpUrl(cleaned)) return null;

  const parsed = new URL(cleaned);
  // Converte espelhos de embed do Twitter/X e Instagram para a URL original aceita pelo yt-dlp
  const host = parsed.hostname.toLowerCase().replace(/^www\./, '').replace(/^m\./, '');
  if (['vxtwitter.com', 'fxtwitter.com', 'fixupx.com'].includes(host)) {
    parsed.hostname = 'x.com';
  } else if (['ddinstagram.com', 'instagramez.com'].includes(host)) {
    parsed.hostname = 'instagram.com';
  } else if (host === 'rxddit.com') {
    parsed.hostname = 'reddit.com';
  }

  return parsed.toString();
}

function detectPlatform(urlString) {
  if (!isValidHttpUrl(urlString)) return null;
  const parsed = new URL(urlString);
  const host = parsed.hostname.toLowerCase().replace(/^www\./, '').replace(/^m\./, '');

  for (const platform of SUPPORTED_PLATFORMS) {
    const matched = platform.hosts.some(
      (allowed) => host === allowed || host.endsWith(`.${allowed}`)
    );
    if (matched) return platform.name;
  }
  return null;
}

function extractFirstSupportedUrl(text) {
  if (!text) return null;
  const matches = text.match(URL_REGEX);
  if (!matches) return null;

  for (const match of matches) {
    const normalized = normalizeUrl(match);
    if (!normalized) continue;
    const platform = detectPlatform(normalized);
    if (platform) {
      return { url: normalized, platform };
    }
  }
  return null;
}

module.exports = {
  SUPPORTED_PLATFORMS,
  isValidHttpUrl,
  normalizeUrl,
  detectPlatform,
  extractFirstSupportedUrl,
};
