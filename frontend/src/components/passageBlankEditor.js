import { Node } from '@tiptap/react';
import { Plugin } from '@tiptap/pm/state';
import { Transform } from '@tiptap/pm/transform';

export const BLANK_DRAG_TYPE = 'application/x-ninetypte-passage-blank';

const blankNodeName = 'passageBlank';

export function blankNode(id) {
  return { type: blankNodeName, attrs: { id } };
}

export const PassageBlank = Node.create({
  name: blankNodeName,
  group: 'inline',
  inline: true,
  atom: true,
  draggable: true,
  marks: '',
  addAttributes() {
    return { id: { default: null, rendered: false } };
  },
  parseHTML() {
    return [{
      tag: 'span[data-passage-blank]',
      getAttrs: element => {
        const id = element.getAttribute('data-passage-blank');
        return /^[1-9]\d*$/.test(id) ? { id } : false;
      },
    }];
  },
  renderHTML({ node }) {
    const { id } = node.attrs;
    return ['span', {
      'data-passage-blank': id,
      class: 'inline-block cursor-grab select-none rounded-md border border-cyan-300 bg-cyan-50 px-2 py-0.5 align-baseline text-xs font-semibold text-cyan-800 active:cursor-grabbing [&.ProseMirror-selectednode]:outline-2 [&.ProseMirror-selectednode]:outline-cyan-600 dark:border-cyan-700 dark:bg-cyan-950 dark:text-cyan-200',
    }, `Blank ${id}`];
  },
  addProseMirrorPlugins() {
    return [new Plugin({
      filterTransaction(transaction) {
        if (!transaction.docChanged) return true;
        const ids = new Set();
        let duplicate = false;
        transaction.doc.descendants(node => {
          if (node.type.name !== blankNodeName) return;
          if (ids.has(node.attrs.id)) duplicate = true;
          ids.add(node.attrs.id);
        });
        return !duplicate;
      },
    })];
  },
});

// Keep the stored passage format while editing blanks as draggable inline nodes.
export function loadPassageBlanks(editor) {
  const { schema, options } = editor;
  const document = schema.nodeFromJSON(options.content);
  const matches = [];
  document.descendants((node, pos) => {
    if (!node.isTextblock) return;
    const text = node.textBetween(0, node.content.size, '\n', '\n');
    for (const match of text.matchAll(/\[\[([1-9]\d*)\]\]/g)) {
      const from = pos + 1 + match.index;
      matches.push({ from, to: from + match[0].length, id: match[1] });
    }
    return false;
  });
  const transform = new Transform(document);
  for (const { from, to, id } of matches.reverse()) {
    transform.replaceWith(from, to, schema.nodes[blankNodeName].create({ id }));
  }
  editor.setOptions({ content: transform.doc.toJSON() });
}

export function serializePassageBlanks(node) {
  if (node.type === blankNodeName) return { type: 'text', text: `[[${node.attrs.id}]]` };
  return node.content ? { ...node, content: node.content.map(serializePassageBlanks) } : node;
}
