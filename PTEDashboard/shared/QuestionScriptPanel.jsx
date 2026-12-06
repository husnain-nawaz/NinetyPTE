import { useState } from 'react';
import { DictionaryModal } from '../practice-arena/ToolbarFeatureModals';
import QuestionPassage from './QuestionPassage';

export function resolveQuestionScript(question, fallback, scoredPassage) {
  const { contentSnippet, promptDocument, transcriptText } = question;
  if (promptDocument && contentSnippet?.trim() &&
      (scoredPassage == null || scoredPassage.trim() === contentSnippet.trim())) {
    return { text: contentSnippet, document: promptDocument };
  }
  return { text: fallback ?? (transcriptText?.trim() ? transcriptText : contentSnippet || '') };
}

export function QuestionScriptButton({ expanded, panelId, onToggle }) {
  const appearance = expanded
    ? 'border-orange-700 bg-orange-700 text-white hover:bg-orange-800'
    : 'border-orange-200 bg-white text-orange-800 hover:bg-orange-50 dark:border-orange-800 dark:bg-[#211d1a] dark:text-orange-300 dark:hover:bg-orange-950';

  return (
    <button
      type="button"
      aria-expanded={expanded}
      aria-controls={expanded ? panelId : undefined}
      onClick={onToggle}
      className={`cursor-pointer rounded-full border px-5 py-1.5 text-xs font-semibold transition ${appearance}`}
    >
      Script
    </button>
  );
}

export default function QuestionScriptPanel({ id, script }) {
  const [dictionaryWord, setDictionaryWord] = useState('');
  const titleId = `${id}-title`;

  return (
    <section
      id={id}
      aria-labelledby={titleId}
      className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-zinc-700 dark:bg-[#181c23]"
    >
      <h2
        id={titleId}
        className="border-b border-teal-200 bg-teal-50/60 px-5 py-3 text-center text-base font-bold text-slate-900 dark:border-teal-900 dark:bg-teal-950/40 dark:text-zinc-100"
      >
        Script
      </h2>
      <QuestionPassage
        text={script.text}
        document={script.document}
        className="px-5 py-4 text-base leading-7 text-slate-700 sm:px-6 sm:leading-8 dark:text-zinc-200"
        renderText={(text) => text ? text.split(/(\p{L}+(?:['\u2019-]\p{L}+)*)/u).map((part, index) => (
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
      />
      {dictionaryWord && (
        <DictionaryModal nativeDialog initialWord={dictionaryWord} onClose={() => setDictionaryWord('')} />
      )}
    </section>
  );
}
