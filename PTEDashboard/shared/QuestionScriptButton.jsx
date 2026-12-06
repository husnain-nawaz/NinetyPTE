import { useId, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { DictionaryModal } from '../practice-arena/ToolbarFeatureModals';

export default function QuestionScriptButton({ script }) {
  const dialogRef = useRef(null);
  const dialogId = useId();
  const titleId = useId();
  const [open, setOpen] = useState(false);
  const [dictionaryWord, setDictionaryWord] = useState('');

  function showScript() {
    dialogRef.current.showModal();
    setOpen(true);
  }

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-controls={dialogId}
        onClick={showScript}
        className="rounded-full border border-[#f2be96] bg-white px-5 py-1.5 text-xs font-semibold text-[#b65b1b] transition cursor-pointer hover:bg-orange-50 dark:border-orange-800 dark:bg-[#211d1a] dark:text-orange-300 dark:hover:bg-orange-950"
      >
        Script
      </button>

      <dialog
        ref={dialogRef}
        id={dialogId}
        aria-labelledby={titleId}
        onClose={() => setOpen(false)}
        onClick={(event) => {
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}
        className="m-auto w-[calc(100%_-_2rem)] max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-xl backdrop:bg-slate-950/50 dark:border-zinc-700 dark:bg-[#181c23] dark:text-zinc-100"
      >
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-5 py-3 dark:border-zinc-700">
          <h2 id={titleId} className="text-base font-bold">Script</h2>
          <button
            type="button"
            onClick={() => dialogRef.current.close()}
            aria-label="Close script"
            className="grid size-8 place-items-center rounded-full text-slate-500 transition cursor-pointer hover:bg-slate-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            <X aria-hidden="true" className="size-4" />
          </button>
        </div>

        {open && (
          <div className="max-h-[65dvh] overflow-y-auto overscroll-contain px-5 py-4 sm:px-6">
            <p className="whitespace-pre-wrap break-words text-sm leading-7 text-slate-700 dark:text-zinc-300">
              {script ? script.split(/(\p{L}+(?:['\u2019-]\p{L}+)*)/u).map((part, index) => (
                index % 2 ? (
                  <button
                    key={index}
                    type="button"
                    aria-haspopup="dialog"
                    aria-label={`Look up ${part}`}
                    onClick={(event) => {
                      event.currentTarget.focus({ preventScroll: true });
                      setDictionaryWord(part.replaceAll('\u2019', "'"));
                    }}
                    className="cursor-pointer rounded-sm hover:bg-teal-50 hover:text-teal-700 focus-visible:outline-2 focus-visible:outline-teal-600 dark:hover:bg-teal-950 dark:hover:text-teal-200"
                  >
                    {part}
                  </button>
                ) : part
              )) : 'No script has been saved for this question.'}
            </p>
          </div>
        )}
      </dialog>
      {dictionaryWord && (
        <DictionaryModal nativeDialog initialWord={dictionaryWord} onClose={() => setDictionaryWord('')} />
      )}
    </>
  );
}
