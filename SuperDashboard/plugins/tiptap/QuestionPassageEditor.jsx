import { useEffect, useState } from 'react';
import { EditorContent, useEditor, useEditorState } from '@tiptap/react';
import { Slice } from '@tiptap/pm/model';
import StarterKit from '@tiptap/starter-kit';
import { Bold, GripVertical, Heading2, Heading3, Italic, Link2, List, ListOrdered, Underline } from 'lucide-react';
import { normalizeRichTextLink, passagePlainText, plainPassageDocument } from '../../../backend/modules/question-bank/questionPassage.js';
import { BLANK_DRAG_TYPE, blankNode, loadPassageBlanks, PassageBlank, serializePassageBlanks } from './passageBlankEditor';

const starterOptions = {
  blockquote: false,
  code: false,
  codeBlock: false,
  heading: { levels: [2, 3] },
  horizontalRule: false,
  link: {
    autolink: false,
    linkOnPaste: false,
    openOnClick: false,
    isAllowedUri: (href) => Boolean(normalizeRichTextLink(href)),
    HTMLAttributes: { target: null, rel: null, class: 'cursor-text underline underline-offset-2' },
  },
  trailingNode: false,
};
const extensions = [StarterKit.configure(starterOptions)];
const blankExtensions = [...extensions, PassageBlank];
const compactExtensions = [StarterKit.configure({
  ...starterOptions,
  heading: false,
  bulletList: false,
  orderedList: false,
  listItem: false,
  listKeymap: false,
})];

const inlineTools = [
  { label: 'Bold', icon: Bold, type: 'bold', apply: (chain) => chain.toggleBold() },
  { label: 'Italic', icon: Italic, type: 'italic', apply: (chain) => chain.toggleItalic() },
  { label: 'Underline', icon: Underline, type: 'underline', apply: (chain) => chain.toggleUnderline() },
];
const passageTools = [
  ...inlineTools,
  { label: 'Heading 2', icon: Heading2, type: 'heading', attrs: { level: 2 }, apply: (chain) => chain.toggleHeading({ level: 2 }) },
  { label: 'Heading 3', icon: Heading3, type: 'heading', attrs: { level: 3 }, apply: (chain) => chain.toggleHeading({ level: 3 }) },
  { label: 'Bulleted list', icon: List, type: 'bulletList', apply: (chain) => chain.toggleBulletList() },
  { label: 'Numbered list', icon: ListOrdered, type: 'orderedList', apply: (chain) => chain.toggleOrderedList() },
];

const toolButtonClass = 'grid size-8 cursor-pointer place-items-center rounded-md text-slate-600 hover:bg-slate-200 aria-pressed:bg-cyan-100 aria-pressed:text-cyan-800 disabled:opacity-50 dark:text-zinc-200 dark:hover:bg-zinc-700 dark:aria-pressed:bg-cyan-950 dark:aria-pressed:text-cyan-200';

export default function QuestionPassageEditor({
  id,
  text,
  document,
  onChange,
  nextBlankId,
  compact = false,
  disabled = false,
  placeholder = 'Enter or paste the question passage',
}) {
  const [linkDraft, setLinkDraft] = useState(null);
  const tools = compact ? inlineTools : passageTools;
  const editor = useEditor({
    extensions: nextBlankId ? blankExtensions : compact ? compactExtensions : extensions,
    content: document || plainPassageDocument(text),
    editable: !disabled,
    onBeforeCreate: ({ editor }) => {
      if (nextBlankId) loadPassageBlanks(editor);
    },
    enableInputRules: false,
    enablePasteRules: false,
    editorProps: {
      handleDrop(view, event) {
        if (!nextBlankId || event.dataTransfer?.getData(BLANK_DRAG_TYPE) !== id) return false;
        const target = view.posAtCoords({ left: event.clientX, top: event.clientY });
        if (!target || !view.state.doc.resolve(target.pos).parent.inlineContent) return true;
        const { from, to } = view.state.selection;
        const position = target.pos >= from && target.pos <= to ? { from, to } : target.pos;
        editor.chain().focus().insertContentAt(position, blankNode(nextBlankId)).run();
        return true;
      },
      clipboardTextParser(text, context) {
        const passage = context.doc.type.schema.nodeFromJSON(plainPassageDocument(text));
        return Slice.maxOpen(passage.content);
      },
      attributes: {
        id,
        role: 'textbox',
        'aria-multiline': 'true',
        'aria-labelledby': `${id}-label`,
        class: `whitespace-pre-wrap break-words px-4 py-3 text-sm leading-7 focus:outline-none [&_p:not(:first-child)]:mt-2 ${
          compact ? 'min-h-20' : 'min-h-40 [&_h2]:text-lg [&_h2]:font-bold [&_h3]:text-base [&_h3]:font-semibold [&_ol]:list-decimal [&_ul]:list-disc [&_ol]:pl-6 [&_ul]:pl-6'
        }`,
      },
    },
    onUpdate: ({ editor }) => {
      const json = editor.getJSON();
      const updatedDocument = nextBlankId ? serializePassageBlanks(json) : json;
      onChange(passagePlainText(updatedDocument), updatedDocument);
    },
  });
  useEffect(() => {
    editor?.setEditable(!disabled, false);
  }, [editor, disabled]);

  const toolbar = useEditorState({
    editor,
    selector: ({ editor }) => ({
      activeTools: tools.map(({ type, attrs }) => editor?.isActive(type, attrs) ?? false),
      canLink: Boolean(editor && (!editor.state.selection.empty || editor.isActive('link'))),
      linkActive: editor?.isActive('link') ?? false,
    }),
  });

  const openLink = () => {
    if (!editor || !toolbar?.canLink) return;
    if (editor.state.selection.empty) editor.commands.extendMarkRange('link');
    const { from, to } = editor.state.selection;
    const href = editor.getAttributes('link').href || '';
    setLinkDraft({ from, to, href, hasLink: Boolean(href), error: '' });
  };

  const closeLink = () => {
    setLinkDraft(null);
    editor?.commands.focus();
  };

  const applyLink = (remove = false) => {
    if (!editor || !linkDraft) return;
    const href = normalizeRichTextLink(linkDraft.href);
    if (!remove && !href) {
      setLinkDraft({ ...linkDraft, error: 'Enter an https://, http://, or /page link.' });
      return;
    }
    const chain = editor.chain().focus().setTextSelection({ from: linkDraft.from, to: linkDraft.to });
    if (remove) chain.unsetLink().run();
    else chain.setLink({ href }).run();
    setLinkDraft(null);
  };

  return (
    <div className="overflow-hidden rounded-xl border border-slate-300 bg-white text-slate-900 focus-within:border-cyan-500 dark:border-zinc-700 dark:bg-[#181c23] dark:text-zinc-100">
      <div role="group" aria-label="Text formatting" className="flex flex-wrap gap-1 border-b border-slate-200 bg-slate-50 p-2 dark:border-zinc-700 dark:bg-zinc-900">
        {tools.map(({ label, icon: Icon, apply }, index) => (
          <button
            key={label}
            type="button"
            aria-label={label}
            aria-pressed={toolbar?.activeTools[index] ?? false}
            title={label}
            disabled={!editor || disabled}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => editor && apply(editor.chain().focus()).run()}
            className={toolButtonClass}
          >
            <Icon aria-hidden="true" className="size-4" />
          </button>
        ))}
        <button
          type="button"
          aria-label={toolbar?.linkActive ? 'Edit link' : 'Add link'}
          aria-expanded={Boolean(linkDraft)}
          title={toolbar?.linkActive ? 'Edit link' : 'Link selected text'}
          disabled={disabled || !toolbar?.canLink}
          onMouseDown={(event) => event.preventDefault()}
          onClick={linkDraft ? closeLink : openLink}
          className={toolButtonClass}
        >
          <Link2 aria-hidden="true" className="size-4" />
        </button>
        {nextBlankId && (
          <button type="button" disabled={!editor} draggable={Boolean(editor)}
            onDragStart={event => {
              event.dataTransfer.setData(BLANK_DRAG_TYPE, id);
              event.dataTransfer.effectAllowed = 'copy';
            }}
            onClick={() => editor?.chain().focus().insertContent(blankNode(nextBlankId)).run()}
            title="Drag into the passage or click to insert at the cursor"
            className="ml-2 inline-flex cursor-grab items-center gap-1 rounded-md border border-cyan-600 px-2.5 text-xs font-bold text-cyan-700 hover:bg-cyan-50 active:cursor-grabbing dark:text-cyan-300">
            <GripVertical aria-hidden="true" className="size-4" />
            Blank
          </button>
        )}
      </div>
      {linkDraft && (
        <div className="space-y-1 border-b border-slate-200 px-3 py-2 dark:border-zinc-700">
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor={`${id}-link-url`} className="text-xs font-semibold">Link URL</label>
            <input
              autoFocus
              id={`${id}-link-url`}
              value={linkDraft.href}
              onChange={(event) => setLinkDraft({ ...linkDraft, href: event.target.value, error: '' })}
              onKeyDown={(event) => {
                if (event.key !== 'Enter' && event.key !== 'Escape') return;
                event.preventDefault();
                event.stopPropagation();
                if (event.key === 'Enter') applyLink();
                else closeLink();
              }}
              inputMode="url"
              placeholder="https://example.com or /pricing"
              aria-invalid={Boolean(linkDraft.error)}
              className="min-w-40 flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm dark:border-zinc-700"
            />
            <button type="button" onClick={() => applyLink()} className="rounded-lg bg-cyan-700 px-3 py-2 text-xs font-bold text-white">Apply Link</button>
            {linkDraft.hasLink && (
              <button type="button" onClick={() => applyLink(true)} className="px-2 py-1 text-xs font-semibold text-rose-600 dark:text-rose-400">Remove Link</button>
            )}
            <button type="button" onClick={closeLink} className="px-2 py-1 text-xs font-semibold">Cancel</button>
          </div>
          {linkDraft.error && <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">{linkDraft.error}</p>}
        </div>
      )}
      <div className="relative">
        {!text && (
          <span aria-hidden="true" className="pointer-events-none absolute left-4 top-3 text-sm leading-7 text-slate-500">
            {placeholder}
          </span>
        )}
        <EditorContent editor={editor} />
      </div>
    </div>
  );
}
