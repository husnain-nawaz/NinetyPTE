import { useMemo } from 'react';
import { normalizePassageDocument, normalizeRichTextLink, passagePlainText } from '../../backend/modules/question-bank/questionPassage.js';

const markTags = new Map([
  ['bold', 'strong'],
  ['italic', 'em'],
  ['underline', 'u'],
  ['strike', 's'],
]);
const blockStyles = {
  paragraph: { tag: 'p', className: 'min-h-[1lh]' },
  bulletList: { tag: 'ul', className: 'list-disc pl-6' },
  orderedList: { tag: 'ol', className: 'list-decimal pl-6' },
  listItem: { tag: 'li', className: 'space-y-1' },
};

function PassageChildren({ nodes, renderText }) {
  const groups = [];
  for (const node of nodes || []) {
    const link = node.type === 'text' && node.marks?.find((mark) => mark.type === 'link');
    const href = link ? normalizeRichTextLink(link.attrs?.href) : '';
    const previous = groups.at(-1);
    if (href && previous?.href === href) previous.nodes.push(node);
    else groups.push({ href, nodes: [node] });
  }

  return groups.map(({ href, nodes }, index) => href ? (
    <a key={index} href={href} className="underline underline-offset-2 hover:decoration-2">
      {nodes.map((node, index) => <PassageNode key={index} node={node} renderText={renderText} />)}
    </a>
  ) : <PassageNode key={index} node={nodes[0]} renderText={renderText} />);
}

function PassageNode({ node, renderText }) {
  if (node.type === 'hardBreak') return <br />;
  if (node.type === 'text') {
    return (node.marks || []).reduce((content, mark) => {
      const Tag = markTags.get(mark.type);
      return Tag ? <Tag>{content}</Tag> : content;
    }, renderText(node.text));
  }

  const children = <PassageChildren nodes={node.content} renderText={renderText} />;
  if (node.type === 'doc') return children;
  if (node.type === 'heading') {
    return node.attrs?.level === 3
      ? <h3 className="text-base font-bold">{children}</h3>
      : <h2 className="text-lg font-bold">{children}</h2>;
  }
  const style = Object.hasOwn(blockStyles, node.type) ? blockStyles[node.type] : null;
  if (!style) return null;
  const Tag = style.tag;
  return <Tag className={style.className} start={node.type === 'orderedList' ? node.attrs?.start : undefined}>{children}</Tag>;
}

export function PassageContent({ document, renderText = (value) => value }) {
  return <PassageNode node={document} renderText={renderText} />;
}

export default function QuestionPassage({ text, document, renderText = (value) => value, className = '' }) {
  const formatted = useMemo(() => {
    const normalized = normalizePassageDocument(document);
    return passagePlainText(normalized).trim() ? normalized : null;
  }, [document]);

  return formatted ? (
    <div className={`space-y-3 whitespace-pre-wrap break-words ${className}`}>
      <PassageContent document={formatted} renderText={renderText} />
    </div>
  ) : (
    <p className={`whitespace-pre-wrap break-words ${className}`}>{renderText(text || '')}</p>
  );
}
