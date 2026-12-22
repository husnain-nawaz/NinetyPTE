import { parseJsonColumn } from '../../shared/jsonUtils.js';

const inlineNodes = ['text', 'hardBreak'];
const blockNodes = ['paragraph', 'heading', 'bulletList', 'orderedList'];
const childrenByType = new Map([
  ['doc', blockNodes],
  ['paragraph', inlineNodes],
  ['heading', inlineNodes],
  ['bulletList', ['listItem']],
  ['orderedList', ['listItem']],
  ['listItem', blockNodes],
]);
const textMarks = new Set(['bold', 'italic', 'underline', 'strike']);

export function normalizeRichTextLink(value) {
  if (typeof value !== 'string') return '';
  const href = value.trim();
  if (!href || href.length > 2048 || /[\s\\\p{Cc}]/u.test(href)) return '';
  if (href.startsWith('/') && !href.startsWith('//')) return href;
  if (!/^https?:\/\//i.test(href)) return '';
  try {
    const url = new URL(href);
    return url.username || url.password ? '' : href;
  } catch {
    return '';
  }
}

function normalizeMark(mark) {
  if (textMarks.has(mark?.type)) return { type: mark.type };
  const href = mark?.type === 'link' && normalizeRichTextLink(mark.attrs?.href);
  return href ? { type: 'link', attrs: { href } } : null;
}

function normalizeNode(node, depth = 0) {
  if (!node || depth > 20) return null;
  const { type } = node;
  if (type === 'text') {
    if (typeof node.text !== 'string' || !node.text) return null;
    const marks = Array.isArray(node.marks)
      ? node.marks.map(normalizeMark).filter(Boolean)
      : [];
    return { type, text: node.text, ...(marks.length && { marks }) };
  }
  if (type === 'hardBreak') return { type };

  const allowedChildren = childrenByType.get(type);
  if (!allowedChildren || (node.content !== undefined && !Array.isArray(node.content))) return null;
  const children = [];
  for (const child of node.content || []) {
    if (!allowedChildren.includes(child?.type)) return null;
    const normalized = normalizeNode(child, depth + 1);
    if (!normalized) return null;
    children.push(normalized);
  }
  if (type === 'listItem' && children[0]?.type !== 'paragraph') return null;
  if (['doc', 'bulletList', 'orderedList'].includes(type) && !children.length) return null;

  const result = { type, ...(children.length && { content: children }) };
  if (type === 'heading') result.attrs = { level: node.attrs?.level === 3 ? 3 : 2 };
  if (type === 'orderedList') {
    const start = node.attrs?.start;
    result.attrs = { start: Number.isSafeInteger(start) && start > 0 ? start : 1 };
  }
  return result;
}

export function normalizePassageDocument(document) {
  return document?.type === 'doc' ? normalizeNode(document) : null;
}

export function passagePlainText(node) {
  if (!node) return '';
  if (node.type === 'text') return node.text;
  if (node.type === 'hardBreak') return '\n';
  const separator = ['paragraph', 'heading'].includes(node.type) ? '' : '\n';
  return (node.content || []).map(passagePlainText).join(separator);
}

export function readPracticePassage(document, text) {
  const normalized = normalizePassageDocument(parseJsonColumn(document));
  const formattedText = passagePlainText(normalized).trim();
  return {
    promptDocument: formattedText ? normalized : null,
    promptText: formattedText || (typeof text === 'string' ? text.trim() : ''),
  };
}

export function plainPassageDocument(text = '') {
  const content = [];
  text.split(/\r\n|\r|\n/).forEach((line, index) => {
    if (index) content.push({ type: 'hardBreak' });
    if (line) content.push({ type: 'text', text: line });
  });
  return { type: 'doc', content: [{ type: 'paragraph', ...(content.length && { content }) }] };
}
