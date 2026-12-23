export const SITE_SUPPORT_CONTROL = 'site_support';
export const SITE_SUPPORT_ENDPOINT = `/api/ui-control/${SITE_SUPPORT_CONTROL}`;
export const TAWK_INBOX_URL = 'https://dashboard.tawk.to/';

const widgetPath = /^\/([a-f0-9]{24})\/([a-z0-9]{1,32})\/?$/i;
const snippetUrl = /["'](https:\/\/embed\.tawk\.to\/[^"'\s]+)["']/i;

export function getTawkChatUrl(value) {
  if (typeof value !== 'string' || value.length > 16_000) return '';
  const input = snippetUrl.exec(value)?.[1] ?? value.trim();
  let url;
  try {
    url = new URL(input);
  } catch {
    return '';
  }
  if (url.username || url.password || url.protocol !== 'https:') return '';
  const path = url.origin === 'https://embed.tawk.to' ? url.pathname
    : url.origin === 'https://tawk.to' && url.pathname.startsWith('/chat/') ? url.pathname.slice(5) : '';
  const widget = widgetPath.exec(path);
  return widget ? `https://tawk.to/chat/${widget[1]}/${widget[2]}` : '';
}
