export const DASHBOARD_CONTENT_KEY = 'student_dashboard_content';
export const DASHBOARD_VIDEO_LIMIT = 100;
export const DASHBOARD_TRACKS = ['academic', 'core'];
export const DASHBOARD_VIDEO_TRACK_LABELS = { academic: 'PTE Academic', core: 'PTE Core', both: 'Both tracks' };
export const DASHBOARD_VIDEO_PLACEMENTS = { showOnDashboard: 'Dashboard video guide', showInGuide: 'Full video guide page' };

export function dashboardVideoPlacements(video) {
  return { showOnDashboard: video?.showOnDashboard !== false, showInGuide: video?.showInGuide !== false };
}

export function dashboardHomeVideos(content) {
  return content?.dashboardVideos ?? content?.videos ?? [];
}

const YOUTUBE_ID = /^[\w-]{11}$/;
const MEDIA_FILE_URL = /^\/api\/media\/file\/[a-z\d_-]{6,96}$/i;
export const DASHBOARD_SOCIALS = {
  youtube: { label: 'YouTube', hosts: ['youtube.com', 'youtu.be'] },
  instagram: { label: 'Instagram', hosts: ['instagram.com'] },
  whatsapp: { label: 'WhatsApp', hosts: ['wa.me', 'whatsapp.com', 'chat.whatsapp.com', 'api.whatsapp.com'] },
  linkedin: { label: 'LinkedIn', hosts: ['linkedin.com'] },
  x: { label: 'X', hosts: ['x.com', 'twitter.com'] },
  facebook: { label: 'Facebook', hosts: ['facebook.com', 'fb.com'] },
};

export function dashboardVideoSource(value) {
  if (typeof value !== 'string' || value.length > 1024) return null;
  if (MEDIA_FILE_URL.test(value)) return { type: 'file', url: value };
  try {
    const url = new URL(value.trim());
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;
    const host = url.hostname.replace(/^www\./, '');
    const [kind, code] = url.pathname.split('/').filter(Boolean);
    const id = host === 'youtu.be' ? kind : ['youtube.com', 'm.youtube.com', 'youtube-nocookie.com'].includes(host)
      ? (['embed', 'shorts', 'live'].includes(kind) ? code : url.searchParams.get('v')) : null;
    if (YOUTUBE_ID.test(id ?? '')) return { type: 'youtube', id, url: `https://www.youtube.com/watch?v=${id}` };
    if (/\.(mp4|webm)$/i.test(url.pathname)) return { type: 'file', url: url.href };
  } catch {
    return null;
  }
  return null;
}

export function dashboardImageUrl(value) {
  if (typeof value !== 'string' || value.length > 1024) return '';
  if (MEDIA_FILE_URL.test(value)) return value;
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === 'https:' && !parsed.username && !parsed.password && !parsed.port ? parsed.href : '';
  } catch {
    return '';
  }
}

export function dashboardCommunityUrl(value) {
  if (typeof value !== 'string' || value.length > 250) return '';
  try {
    const url = new URL(value.trim());
    if (url.origin === 'https://t.me' && !url.username && !url.password && /^\/(?:[\w+-]+|joinchat\/[\w-]+)\/?$/.test(url.pathname)) {
      return `${url.origin}${url.pathname}`;
    }
  } catch {
    return '';
  }
  return '';
}

export function dashboardSocialUrl(platform, value) {
  if (!Object.hasOwn(DASHBOARD_SOCIALS, platform) || typeof value !== 'string' || value.length > 400) return '';
  try {
    const url = new URL(value.trim());
    const host = url.hostname.replace(/^(www|m)\./, '');
    if (url.protocol === 'https:' && !url.username && !url.password && !url.port && DASHBOARD_SOCIALS[platform].hosts.includes(host)) return url.href;
  } catch {
    return '';
  }
  return '';
}
