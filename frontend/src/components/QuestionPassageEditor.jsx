import { EditorContent, useEditor, useEditorState } from '@tiptap/react';
import { Slice } from '@tiptap/pm/model';
import StarterKit from '@tiptap/starter-kit';
import { Bold, Heading2, Heading3, Italic, List, ListOrdered, Underline } from 'lucide-react';
import { passagePlainText, plainPassageDocument } from '../../../backend/modules/question-bank/questionPassage.js';

const extensions = [StarterKit.configure({
  blockquote: false,
  code: false,
  codeBlock: false,
  heading: { levels: [2, 3] },
  horizontalRule: false,
  link: false,
  trailingNode: false,
})];

const tools = [
  { label: 'Bold', icon: Bold, type: 'bold', apply: (chain) => chain.toggleBold() },
  { label: 'Italic', icon: Italic, type: 'italic', apply: (chain) => chain.toggleItalic() },
  { label: 'Underline', icon: Underline, type: 'underline', apply: (chain) => chain.toggleUnderline() },
  { label: 'Heading 2', icon: Heading2, type: 'heading', attrs: { level: 2 }, apply: (chain) => chain.toggleHeading({ level: 2 }) },
  { label: 'Heading 3', icon: Heading3, type: 'heading', attrs: { level: 3 }, apply: (chain) => chain.toggleHeading({ level: 3 }) },
  { label: 'Bulleted list', icon: List, type: 'bulletList', apply: (chain) => chain.toggleBulletList() },
  { label: 'Numbered list', icon: ListOrdered, type: 'orderedList', apply: (chain) => chain.toggleOrderedList() },
];

export default function QuestionPassageEditor({ id, text, document, onChange, blankMarker }) {
  const editor = useEditor({
    extensions,
    content: document || plainPassageDocument(text),
    enableInputRules: false,
    enablePasteRules: false,
    editorProps: {
      clipboardTextParser(text, context) {
        const passage = context.doc.type.schema.nodeFromJSON(plainPassageDocument(text));
        return Slice.maxOpen(passage.content);
      },
      attributes: {
        id,
        role: 'textbox',
        'aria-multiline': 'true',
        'aria-labelledby': `${id}-label`,
        class: 'min-h-40 whitespace-pre-wrap break-words px-4 py-3 text-sm leading-7 focus:outline-none [&_h2]:text-lg [&_h2]:font-bold [&_h3]:text-base [&_h3]:font-semibold [&_ol]:list-decimal [&_ul]:list-disc [&_ol]:pl-6 [&_ul]:pl-6 [&_p:not(:first-child)]:mt-2',
      },
    },
    onUpdate: ({ editor }) => {
      const updatedDocument = editor.getJSON();
      onChange(passagePlainText(updatedDocument), updatedDocument);
    },
  });
  const activeTools = useEditorState({
    editor,
    selector: ({ editor }) => tools.map(({ type, attrs }) => editor?.isActive(type, attrs) ?? false),
  });

  return (
    <div className="overflow-hidden rounded-xl border border-slate-300 bg-white text-slate-900 focus-within:border-cyan-500 dark:border-zinc-700 dark:bg-[#181c23] dark:text-zinc-100">
      <div role="group" aria-label="Passage formatting" className="flex flex-wrap gap-1 border-b border-slate-200 bg-slate-50 p-2 dark:border-zinc-700 dark:bg-zinc-900">
        {tools.map(({ label, icon: Icon, apply }, index) => (
          <button
            key={label}
            type="button"
            aria-label={label}
            aria-pressed={activeTools?.[index] ?? false}
            title={label}
            disabled={!editor}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => editor && apply(editor.chain().focus()).run()}
            className="grid size-8 cursor-pointer place-items-center rounded-md text-slate-600 hover:bg-slate-200 aria-pressed:bg-cyan-100 aria-pressed:text-cyan-800 disabled:opacity-50 dark:text-zinc-200 dark:hover:bg-zinc-700 dark:aria-pressed:bg-cyan-950 dark:aria-pressed:text-cyan-200"
          >
            <Icon aria-hidden="true" className="size-4" />
          </button>
        ))}
        {blankMarker && (
          <button type="button" disabled={!editor}
            onMouseDown={event => event.preventDefault()}
            onClick={() => editor?.chain().focus().insertContent(blankMarker).run()}
            className="ml-2 rounded-md border border-cyan-600 px-3 text-xs font-bold text-cyan-700 hover:bg-cyan-50 dark:text-cyan-300">
            Insert blank
          </button>
        )}
      </div>
      <div className="relative">
        {!text && (
          <span aria-hidden="true" className="pointer-events-none absolute left-4 top-3 text-sm leading-7 text-slate-500">
            Enter or paste the question passage
          </span>
        )}
        <EditorContent editor={editor} />
      </div>
    </div>
  );
}
