export const PUCK_BLOCK_FIELDS = {
  Heading: { text: 200 },
  Paragraph: { text: 5000 },
  Image: { url: 2048, alt: 300 },
  Button: { label: 100, url: 2048 },
};

export function normalizePuckUrl(value) {
  if (typeof value !== 'string') return '';
  const url = value.trim();
  if (/\s|\\/.test(url)) return '';
  if (url.startsWith('/') && !url.startsWith('//')) return url;
  if (!/^https:\/\//i.test(url)) return '';

  try {
    const parsed = new URL(url);
    return !parsed.username && !parsed.password ? url : '';
  } catch {
    return '';
  }
}

export function normalizePuckContent(data) {
  if (!Array.isArray(data?.content) || data.content.length > 60) return null;

  const content = [];
  const ids = new Set();
  for (const block of data.content) {
    const id = block?.props?.id;
    if (typeof block?.type !== 'string' || !Object.hasOwn(PUCK_BLOCK_FIELDS, block.type)) return null;
    if (typeof id !== 'string' || !/^[\w-]{1,128}$/.test(id) || ids.has(id)) return null;
    ids.add(id);

    const props = { id };
    for (const [field, maxLength] of Object.entries(PUCK_BLOCK_FIELDS[block.type])) {
      const value = block.props[field];
      if (typeof value !== 'string' || value.length > maxLength) return null;
      props[field] = field === 'url' ? normalizePuckUrl(value) : value;
      if (field === 'url' && value.trim() && !props[field]) return null;
    }
    content.push({ type: block.type, props });
  }

  return { root: { props: {} }, content };
}
