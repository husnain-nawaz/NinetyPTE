import { useState } from 'react';
import { DictionaryModal, DictionaryPassage } from '../practice-arena/ToolbarFeatureModals';

export function resolveQuestionScript(question, fallback, scoredPassage) {
  const { contentSnippet, promptDocument, transcriptText, modelAnswer } = question || {};
  const transcriptDocument = modelAnswer?.transcriptDocument;
  if (transcriptDocument && transcriptText?.trim() &&
      (fallback == null || fallback.trim() === transcriptText.trim()) &&
      (scoredPassage == null || scoredPassage.trim() === transcriptText.trim())) {
    return { text: transcriptText, document: transcriptDocument };
  }
  if (promptDocument && contentSnippet?.trim() &&
      (scoredPassage == null || scoredPassage.trim() === contentSnippet.trim())) {
    return { text: contentSnippet, document: promptDocument };
  }
  return { text: fallback ?? (transcriptText?.trim() ? transcriptText : contentSnippet || '') };
}

export function QuestionScriptButton({
  className = 'cursor-pointer rounded-full border px-5 py-1.5 text-xs font-semibold transition',
  expanded,
  panelId,
  onToggle,
}) {
  const appearance = expanded
    ? 'border-orange-700 bg-orange-700 text-white hover:bg-orange-800'
    : 'border-orange-200 bg-white text-orange-800 hover:bg-orange-50 dark:border-orange-800 dark:bg-[#211d1a] dark:text-orange-300 dark:hover:bg-orange-950';

  return (
    <button
      type="button"
      aria-expanded={expanded}
      aria-controls={expanded ? panelId : undefined}
      onClick={onToggle}
      className={`${className} ${appearance}`}
    >
      Script
    </button>
  );
}

export function QuestionScriptWords({ script, className, emptyMessage }) {
  const [dictionaryWord, setDictionaryWord] = useState('');
  return <>
    <DictionaryPassage passage={script} onLookupWord={setDictionaryWord} className={className} emptyMessage={emptyMessage} />
    {dictionaryWord && <DictionaryModal initialWord={dictionaryWord} onClose={() => setDictionaryWord('')} />}
  </>;
}

export default function QuestionScriptPanel({ id, script, embedded = false }) {
  const titleId = `${id}-title`;

  return (
    <section
      id={id}
      aria-labelledby={embedded ? undefined : titleId}
      className={embedded ? 'border-t border-theme-primary/15 dark:border-theme-dark-accent/25' : 'overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-zinc-700 dark:bg-[#181c23]'}
    >
      {!embedded && <h2
        id={titleId}
        className="border-b border-teal-200 bg-teal-50/60 px-5 py-3 text-center text-base font-bold text-slate-900 dark:border-teal-900 dark:bg-teal-950/40 dark:text-zinc-100"
      >
        Script
      </h2>}
      <QuestionScriptWords
        script={script}
        emptyMessage="No script has been saved for this question."
        className="px-5 py-4 text-base leading-7 text-slate-700 sm:px-6 sm:leading-8 dark:text-zinc-200"
      />
    </section>
  );
}
