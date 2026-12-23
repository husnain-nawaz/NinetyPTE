import { useState } from 'react';
import { ArrowUpRight, Link2Off, Paperclip } from 'lucide-react';
import { Link } from 'react-router-dom';
import { APEX_PANEL_PATH } from '../../../backend/shared/apexPanel.js';
import FileManagerDialog from './FileManagerDialog';
import { findPracticeTaskMeta } from '../../../backend/shared/practiceTasksMeta.js';
import { formatQuestionReference } from '../../../backend/shared/questionReference.js';

const TRACK_LABELS = { academic: 'PTE Academic', core: 'PTE Core' };
const TRACK_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'academic', label: 'Academic' },
  { id: 'core', label: 'Core' },
  { id: 'both', label: 'Both' },
];

function questionPath(question, track) {
  return `${APEX_PANEL_PATH}?${new URLSearchParams({
    view: 'questions',
    skill: question.skill,
    task: question.taskSlug,
    track,
    questionCode: question.questionCode,
  })}`;
}

export default function QuestionAttachmentsDialog({ file, onClose, onOpenQuestion = onClose, deletionBlocked = false }) {
  const [filter, setFilter] = useState('all');
  const questions = file.questionAttachments;
  const counts = { all: questions.length, academic: 0, core: 0, both: 0 };
  for (const question of questions) {
    for (const track of question.tracks) counts[track.id] += 1;
    if (question.tracks.length === 2) counts.both += 1;
  }
  const visibleQuestions = questions.filter((question) => {
    if (filter === 'all') return true;
    if (filter === 'both') return question.tracks.length === 2;
    return question.tracks.some(({ id }) => id === filter);
  });

  return (
    <FileManagerDialog title={deletionBlocked ? 'File is attached to questions' : 'Question attachments'} onClose={onClose}>
      <div className="flex min-w-0 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 dark:border-zinc-700 dark:bg-zinc-950/50">
        <Paperclip aria-hidden="true" className="size-4 shrink-0 text-teal-700 dark:text-teal-300" />
        <span className="break-all text-sm font-semibold">{file.name}</span>
      </div>
      {deletionBlocked && (
        <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
          Detach this file from every linked question before removing it from File Manager.
        </p>
      )}
      {!questions.length ? (
        <div className="rounded-xl border border-dashed border-amber-400/70 bg-amber-50 px-4 py-6 text-center text-amber-950 dark:bg-amber-950/35 dark:text-amber-200">
          <Link2Off aria-hidden="true" className="mx-auto mb-2 size-5" />
          <p className="text-sm font-bold">Not attached</p>
          <p className="mt-1 text-xs">No PTE Academic or PTE Core questions use this file.</p>
        </div>
      ) : (
        <>
          <div role="group" aria-label="Filter questions by track" className="flex flex-wrap gap-2">
            {TRACK_FILTERS.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                aria-pressed={filter === id}
                onClick={() => setFilter(id)}
                className="cursor-pointer rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-bold text-slate-600 hover:border-teal-500 aria-pressed:border-teal-600 aria-pressed:bg-teal-50 aria-pressed:text-teal-800 dark:border-zinc-700 dark:text-zinc-300 dark:aria-pressed:border-teal-500 dark:aria-pressed:bg-teal-950 dark:aria-pressed:text-teal-200"
              >
                {label} <span className="tabular-nums opacity-75">{counts[id]}</span>
              </button>
            ))}
          </div>
          {!visibleQuestions.length ? (
            <p className="py-4 text-center text-sm text-slate-600 dark:text-zinc-300">No attachments for this track filter.</p>
          ) : (
            <ul className="space-y-2">
              {visibleQuestions.map((question) => {
                const task = findPracticeTaskMeta(question.skill, question.taskSlug);
                return (
                  <li key={JSON.stringify([question.questionCode, question.skill, question.taskSlug])} className="rounded-xl border border-slate-200 p-3 dark:border-zinc-700">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <h3 className="min-w-0 break-words text-sm font-bold">{question.title}</h3>
                    </div>
                    <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">
                      {task.slug === question.taskSlug && task.skill === question.skill ? task.title : question.taskSlug}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      {question.tracks.map(({ id, questionId, isActive, inRecycleBin }) => inRecycleBin ? (
                        <span key={id} className="rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:bg-zinc-800 dark:text-zinc-200">
                          {TRACK_LABELS[id]} · Recycle Bin
                        </span>
                      ) : (
                        <Link
                          key={id}
                          to={questionPath(question, id)}
                          onClick={onOpenQuestion}
                          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                            id === 'core'
                              ? 'bg-indigo-50 text-indigo-800 hover:bg-indigo-100 dark:bg-indigo-950 dark:text-indigo-200'
                              : 'bg-teal-50 text-teal-800 hover:bg-teal-100 dark:bg-teal-950 dark:text-teal-200'
                          }`}
                        >
                          {TRACK_LABELS[id]} {formatQuestionReference({ ...question, id: questionId })}{!isActive && ' · Draft'}
                          <ArrowUpRight aria-hidden="true" className="size-3.5" />
                        </Link>
                      ))}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </FileManagerDialog>
  );
}
