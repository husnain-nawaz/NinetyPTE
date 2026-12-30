import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronDown,
  Check,
  Info,
  Monitor,
  Sparkles,
  X,
} from 'lucide-react';
import {
  pauseAllPageAudioPlayers,
  resolveQuestionPromptAudioUrl,
  speakScoreWord,
  stopPronunciation,
} from '../../practice-arena/services/pronunciation';
import QuestionScriptPanel, { QuestionScriptButton } from '../QuestionScriptPanel';
import QuestionPassage from '../QuestionPassage';
import { formatMMSS } from '../formatMMSS';
import AudioWaveformPlayer from './AudioWaveformPlayer';

function ScoreRingCard({ label, score = 0, max = 90, accentClass, ringColor, wideLabel }) {
  const pct = max > 0 ? Math.max(0, Math.min(100, Math.round((score / max) * 100))) : 0;
  const radius = 25;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (pct / 100) * circumference;

  return (
    <div className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-2xs flex flex-col">
      <div className={`${accentClass} py-1.5 text-center text-xs font-bold text-white`}>
        {label}
      </div>
      <div className="flex-1 py-4 px-3 flex flex-col items-center justify-center gap-1.5">
        <div className="relative w-16 h-16 flex items-center justify-center">
          <svg className="w-16 h-16 -rotate-90" viewBox="0 0 64 64" aria-hidden="true">
            <circle cx="32" cy="32" r={radius} fill="none" stroke="#e9eef4" strokeWidth="5" />
            <circle
              cx="32"
              cy="32"
              r={radius}
              fill="none"
              stroke={score > 0 ? ringColor : '#e9eef4'}
              strokeWidth="5"
              strokeDasharray={circumference}
              strokeDashoffset={offset}
              strokeLinecap="round"
            />
          </svg>
          <span className="absolute text-base font-extrabold text-slate-800">{score ?? '—'}</span>
        </div>
        <span className="text-[11px] font-medium text-slate-500">
          {score == null ? 'Unavailable' : wideLabel || `Out of ${max}`}
        </span>
      </div>
    </div>
  );
}

function TimeTakenCard({ timeTaken }) {
  const mins = (timeTaken?.min || '00').split('');
  const secs = (timeTaken?.sec || '00').split('');
  return (
    <div className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-2xs flex flex-col">
      <div className="bg-[#45d0c7] py-1.5 text-center text-xs font-bold text-white">
        Time Taken
      </div>
      {timeTaken === null ? (
        <p className="flex-1 px-4 py-5 text-center text-xs text-slate-500">Time unavailable for this attempt.</p>
      ) : <div className="flex-1 py-5 px-4 flex items-center justify-center gap-6">
        <div className="text-center space-y-1.5">
          <p className="text-xs font-medium text-[#15a39b]">Minute</p>
          <div className="flex items-center gap-1.5">
            {mins.map((d, i) => (
              <span
                key={`m-${i}`}
                className="w-7 h-7 rounded-md bg-[#45d0c7] text-white font-bold text-xs flex items-center justify-center"
              >
                {d}
              </span>
            ))}
          </div>
        </div>
        <div className="text-center space-y-1.5">
          <p className="text-xs font-medium text-[#15a39b]">Second</p>
          <div className="flex items-center gap-1.5">
            {secs.map((d, i) => (
              <span
                key={`s-${i}`}
                className="w-7 h-7 rounded-md bg-[#45d0c7] text-white font-bold text-xs flex items-center justify-center"
              >
                {d}
              </span>
            ))}
          </div>
        </div>
      </div>}
    </div>
  );
}

const SECTION_TRANSITION_MS = 320;
const SECTION_EASING = 'cubic-bezier(0.22, 1, 0.36, 1)';

/**
 * Collapsible teal-header card with smooth height, opacity, and chevron animations.
 */
export function CollapsibleTealSection({
  title,
  defaultOpen = false,
  className = 'rounded-xl border border-slate-200/90 bg-white overflow-hidden',
  headerClassName = 'bg-[#45d0c7] px-4 py-2 text-xs sm:text-[13px] font-bold text-white',
  bodyClassName = 'p-4 text-xs leading-relaxed text-slate-600',
  children,
}) {
  const [state, setState] = useState(defaultOpen ? 'open' : 'closed');
  const open = state === 'open';
  const panelId = useId();
  const contentRef = useRef(null);

  useEffect(() => {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (state === 'opening') {
      if (reducedMotion) {
        const timer = window.setTimeout(() => {
          setState((current) => (current === 'opening' ? 'open' : current));
        }, 0);
        return () => window.clearTimeout(timer);
      }

      let outerRaf = 0;
      let innerRaf = 0;
      outerRaf = window.requestAnimationFrame(() => {
        innerRaf = window.requestAnimationFrame(() => {
          setState((current) => (current === 'opening' ? 'open' : current));
        });
      });
      return () => {
        window.cancelAnimationFrame(outerRaf);
        window.cancelAnimationFrame(innerRaf);
      };
    }

    if (state !== 'closing') return undefined;
    const timer = window.setTimeout(() => {
      setState((current) => (current === 'closing' ? 'closed' : current));
    }, reducedMotion ? 0 : SECTION_TRANSITION_MS + 80);
    return () => window.clearTimeout(timer);
  }, [state]);

  const handleToggle = () => {
    if (state === 'closed') {
      setState('opening');
      return;
    }
    if (state === 'closing') {
      setState('open');
      return;
    }
    contentRef.current?.querySelectorAll('audio, video').forEach((media) => {
      try {
        media.pause();
      } catch {
        // Ignore media elements not yet ready to pause
      }
    });
    setState('closing');
  };

  const handleTransitionEnd = (event) => {
    if (event.target !== event.currentTarget || event.propertyName !== 'grid-template-rows') return;
    setState((current) => (current === 'closing' ? 'closed' : current));
  };

  return (
    <div className={className}>
      <button
        type="button"
        aria-expanded={open || state === 'opening'}
        aria-controls={panelId}
        onClick={handleToggle}
        className={`w-full flex items-center justify-between cursor-pointer ${headerClassName}`}
      >
        <span className="w-4 shrink-0" />
        <span className="flex-1 text-center">{title}</span>
        <ChevronDown
          aria-hidden="true"
          style={{ transitionDuration: `${SECTION_TRANSITION_MS}ms`, transitionTimingFunction: SECTION_EASING }}
          className={`size-4 shrink-0 transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`}
        />
      </button>
      <div
        id={panelId}
        inert={!open}
        onTransitionEnd={handleTransitionEnd}
        style={{ transitionDuration: `${SECTION_TRANSITION_MS}ms`, transitionTimingFunction: SECTION_EASING }}
        className={`grid transition-[grid-template-rows] motion-reduce:transition-none ${
          open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
        }`}
      >
        <div className="min-h-0 overflow-hidden">
          {state !== 'closed' && (
            <div
              ref={contentRef}
              style={{ transitionDuration: `${SECTION_TRANSITION_MS}ms`, transitionTimingFunction: SECTION_EASING }}
              className={`transition-[opacity,transform] motion-reduce:transition-none motion-reduce:transform-none ${
                open ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-1.5'
              } ${bodyClassName}`}
            >
              {children}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function SpeakingQuestionDetails({ audioUrl, imageUrl, videoUrl, script, title }) {
  const audioRef = useRef(null);
  const videoRef = useRef(null);
  const scriptPanelId = useId();
  const [showScript, setShowScript] = useState(false);

  useEffect(() => {
    const audio = audioRef.current;
    const video = videoRef.current;
    return () => {
      audio?.pause();
      video?.pause();
    };
  }, [audioUrl, videoUrl]);

  return (
    <div className="space-y-4">
      {audioUrl && (
        <AudioWaveformPlayer
          bufferRecording
          compact
          audioUrl={audioUrl}
          audioLabel="question audio"
          mediaRef={audioRef}
        />
      )}
      {videoUrl ? (
        <video
          ref={videoRef}
          src={videoUrl}
          aria-label="Question video"
          controls
          playsInline
          preload="metadata"
          data-practice-recording=""
          onPlay={(event) => {
            stopPronunciation();
            pauseAllPageAudioPlayers(event.currentTarget);
          }}
          className="mx-auto w-full max-w-2xl max-h-80 rounded-lg bg-black object-contain"
        />
      ) : imageUrl && (
        <img
          src={imageUrl}
          alt={title ? `Question visual for ${title}` : 'Question visual'}
          className="mx-auto max-h-80 max-w-full rounded-lg object-contain"
        />
      )}
      {script?.text && (
        <QuestionScriptButton
          expanded={showScript}
          panelId={scriptPanelId}
          onToggle={() => setShowScript((previous) => !previous)}
        />
      )}
      {script?.text && showScript && <QuestionScriptPanel id={scriptPanelId} script={script} />}
    </div>
  );
}

function pronounceableWords(text) {
  return String(text || '').split(/(\p{L}+(?:['\u2019-]\p{L}+)*)/u).map((part, index) =>
    index % 2 ? (
      <button key={index} type="button" onClick={() => speakScoreWord(part)}
        className="cursor-pointer rounded-sm hover:bg-slate-100">
        {part}
      </button>
    ) : part
  );
}

function renderHighlightedKeywords(text, keywords = []) {
  if (!keywords.length) return pronounceableWords(text);
  const escaped = keywords.map((kw) => kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  const parts = text.split(new RegExp(`(\\b(?:${escaped})\\b)`, 'gi'));
  return parts.map((part, idx) => {
    const matched = keywords.some((kw) => kw.toLowerCase() === part.toLowerCase());
    return matched ? (
      <span key={idx} className="underline decoration-slate-600 font-semibold text-slate-700">
        {pronounceableWords(part)}
      </span>
    ) : (
      <span key={idx}>{pronounceableWords(part)}</span>
    );
  });
}

function getHeaderSkillStyle(skillLabel) {
  if (skillLabel === 'Speaking') return { bg: 'bg-[#ef944a]', ring: '#ef944a' };
  if (skillLabel === 'Reading') return { bg: 'bg-[#40d957]', ring: '#40d957' };
  if (skillLabel === 'Writing') return { bg: 'bg-[#3b82f6]', ring: '#3b82f6' };
  return { bg: 'bg-[#1c4b82]', ring: '#1c4b82' };
}

function ChoiceAnswerCard({ title, ids, correctIds, optionLabels, emptyText }) {
  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <h3 className="bg-teal-700 px-4 py-2 text-center text-sm font-semibold text-white">{title}</h3>
      <div className="grid min-h-24 place-items-center px-4 py-5 sm:min-h-32">
        {ids?.length ? (
          <ul className="flex flex-wrap justify-center gap-2">
            {ids.map(id => {
              const correct = correctIds.includes(id);
              return (
                <li key={id} title={optionLabels.get(id)}
                  className={`inline-flex min-h-10 min-w-12 items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-sm font-bold ${correct
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : 'border-rose-200 bg-rose-50 text-rose-800'}`}>
                  {correct ? <Check aria-hidden="true" className="size-4" /> : <X aria-hidden="true" className="size-4" />}
                  <span>{id}<span className="sr-only">{`, ${correct ? 'correct' : 'incorrect'}`}</span></span>
                </li>
              );
            })}
          </ul>
        ) : <p className="text-center text-sm text-slate-500">{emptyText}</p>}
      </div>
    </section>
  );
}

function ChoiceScoreReview({ review, scoreCards, questionAudioUrl, responsePrivate }) {
  const { questionText, stem, options = [], correctIds = [], selectedIds, durationSeconds, audioDuration } = review;
  const optionLabels = new Map(options.map(({ id, label }) => [id, label]));
  const [min, sec] = formatMMSS(durationSeconds).split(':');
  return (
    <>
      <CollapsibleTealSection title="Question">
        <div className="space-y-3">
          {questionAudioUrl && (
            <AudioWaveformPlayer bufferRecording compact audioLabel="question audio" audioUrl={questionAudioUrl} durationLabel={audioDuration} />
          )}
          {questionText && <QuestionPassage text={questionText} className="text-sm" />}
          {stem && <p className="text-sm font-semibold text-slate-900">{stem}</p>}
          <ul className="space-y-1.5 text-sm">
            {options.map(({ id, label }) => (
              <li key={id} className="flex gap-2"><strong>{id}.</strong><span>{label}</span></li>
            ))}
          </ul>
        </div>
      </CollapsibleTealSection>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className={`grid gap-3 ${scoreCards.length > 1 ? 'grid-cols-2' : ''}`}>
          {scoreCards.map(({ label, score, max }) => {
            const style = getHeaderSkillStyle(label);
            return <ScoreRingCard key={label} label={label} score={score} max={max} accentClass={style.bg} ringColor={style.ring} />;
          })}
        </div>
        <TimeTakenCard timeTaken={Number.isFinite(durationSeconds) ? { min, sec } : null} />
        <ChoiceAnswerCard title="Correct Answer" ids={correctIds} correctIds={correctIds}
          optionLabels={optionLabels} emptyText="Answer key unavailable for this attempt." />
        <ChoiceAnswerCard title="User’s Response" ids={responsePrivate ? undefined : selectedIds} correctIds={correctIds}
          optionLabels={optionLabels} emptyText={responsePrivate ? 'Response is private.' : selectedIds ? 'No options selected.' : 'Selections unavailable for this attempt.'} />
      </div>
    </>
  );
}

function ScoreOverview({ labels, scores, enablingSkills }) {
  const hasMultipleScores = labels.length > 1;
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
      <div className={`grid gap-3 ${hasMultipleScores ? 'grid-cols-2 md:col-span-5' : 'md:col-span-3'}`}>
        {labels.map((label) => {
          const style = getHeaderSkillStyle(label);
          return (
            <ScoreRingCard key={label} label={label} score={scores?.[label]} accentClass={style.bg} ringColor={style.ring} />
          );
        })}
      </div>
      <div className={`overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs ${hasMultipleScores ? 'md:col-span-7' : 'md:col-span-9'}`}>
        <h2 className="bg-[#45d0c7] py-1.5 text-center text-xs font-bold text-white">Enabling Skills</h2>
        <div className="space-y-3 p-4 text-xs">
          {enablingSkills?.map(({ label, score, max = 90 }) => (
            <div key={label} className="grid grid-cols-12 items-center gap-3">
              <span className="col-span-4 font-medium text-slate-600">{label}</span>
              <div className="col-span-6 h-2 overflow-hidden rounded-full bg-[#e6f0f8]">
                <div className="h-full rounded-full bg-[#7dbff7]" style={{ width: `${Math.round(score / max * 100)}%` }} />
              </div>
              <span className="col-span-2 text-right font-semibold text-slate-700">{score}/{max}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function WritingScoreReview({ scoreLabels, row }) {
  const writing = row.communityResponsePrivate ? undefined : row.writing;
  const seconds = writing?.durationSeconds;
  const elapsed = seconds != null
    ? `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`
    : null;
  const traitFeedback = (row.enablingSkills || []).filter(({ feedback }) => feedback);

  return (
    <>
      <ScoreOverview labels={scoreLabels} scores={row.scores} enablingSkills={row.enablingSkills} />

      <CollapsibleTealSection title="Question">
        <div className="space-y-3">
          {row.questionAudioUrl && <AudioWaveformPlayer bufferRecording compact audioUrl={row.questionAudioUrl} audioLabel="question audio" />}
          {row.writingPassage && <QuestionPassage {...row.writingPassage} className="text-sm" />}
        </div>
      </CollapsibleTealSection>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <h2 className="bg-[#45d0c7] px-4 py-2 text-center text-xs font-bold text-white sm:text-[13px]">
          User&apos;s Response
        </h2>
        <p className="whitespace-pre-wrap break-words p-4 text-sm leading-relaxed text-slate-700">
          {writing?.responseText || (row.communityResponsePrivate ? 'Response is private.' : 'The response text is unavailable for this attempt.')}
        </p>
        {writing && (
          <dl className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-4 py-2.5 text-xs text-slate-600">
            <div className="flex gap-2"><dt>Word count</dt><dd className="font-semibold">{writing.wordCount}</dd></div>
            {elapsed != null && (
              <div className="flex gap-2"><dt>Time taken</dt><dd className="font-semibold tabular-nums">{elapsed}</dd></div>
            )}
          </dl>
        )}
      </section>

      <CollapsibleTealSection title="Suggestions" defaultOpen>
        {row.communityResponsePrivate ? <p className="text-sm text-slate-500">Feedback is private.</p> : traitFeedback.length ? (
          <dl className="space-y-2 text-sm">
            {traitFeedback.map(({ label, feedback }) => (
              <div key={label}>
                <dt className="font-semibold text-slate-800">{label}</dt>
                <dd>{feedback}</dd>
              </div>
            ))}
          </dl>
        ) : <p className="text-sm">{row.aiFeedbackComment || 'Feedback is unavailable for this attempt.'}</p>}
      </CollapsibleTealSection>
    </>
  );
}

/**
 * Shared AI Score and Score Analysis modal for practice attempts.
 */
export default function ScoreAnalysisModal({ taskMeta, row, onClose, children }) {
  const titleId = useId();
  const closeButtonRef = useRef(null);
  const [dictationTab, setDictationTab] = useState('your');
  const [showFeedbackPanel, setShowFeedbackPanel] = useState(Boolean(row.aiFeedbackComment));
  const modalTitle = 'AI Score';
  const questionMedia = row.questionMedia;
  const hasQuestion = row.questionText || row.questionAudioUrl || questionMedia?.script?.text ||
    questionMedia?.audioUrl || questionMedia?.imageUrl || questionMedia?.videoUrl;

  useEffect(() => () => stopPronunciation(), []);
  useLayoutEffect(() => {
    const opener = document.activeElement;
    closeButtonRef.current?.focus({ preventScroll: true });
    return () => {
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  const handleClose = () => {
    stopPronunciation();
    onClose?.();
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[85] flex items-center justify-center bg-slate-900/55 p-4 sm:py-8"
      onClick={handleClose}
    >
      <div
        className="flex max-h-[calc(100dvh-2rem)] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl sm:max-h-[calc(100dvh-4rem)]"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key !== 'Escape') return;
          e.stopPropagation();
          handleClose();
        }}
      >
        {/* Modal Header */}
        <div className="grid shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-3 bg-[#38c6bd] px-5 py-3 text-white">
          <div className="inline-flex min-w-0 items-center gap-2 text-xs sm:text-sm font-bold">
            <Monitor className="w-4 h-4 shrink-0" />
            <span className="truncate">{row.qid}</span>
          </div>

          <div className="text-center leading-tight">
            <h2 id={titleId} className="text-sm sm:text-base font-extrabold">{modalTitle}</h2>
            <p className="text-[11px] text-white/85">ninetypte.com</p>
          </div>

          <button
            ref={closeButtonRef}
            type="button"
            onClick={handleClose}
            aria-label="Close modal"
            className="justify-self-end w-6 h-6 rounded-full bg-white text-[#38c6bd] hover:bg-slate-100 flex items-center justify-center cursor-pointer"
          >
            <X className="w-3.5 h-3.5 stroke-[2.5]" />
          </button>
        </div>

        {/* Body by Task Variant */}
        <div key={row.id || row.qid} className="min-h-0 space-y-4 overflow-y-auto overscroll-contain p-5 sm:p-6">
          {taskMeta.modalType === 'speaking' && (
            <>
              <ScoreOverview labels={taskMeta.scoreLabels} scores={row.scores} enablingSkills={row.enablingSkills} />

              {hasQuestion && (
                <CollapsibleTealSection
                  title={!questionMedia && (row.comparisonMode || row.questionAudioUrl) ? 'Question Passage' : 'Question'}
                >
                  {questionMedia ? (
                    <SpeakingQuestionDetails {...questionMedia} title={row.title} />
                  ) : (
                    <div className="space-y-4">
                      {row.questionAudioUrl && (
                        <AudioWaveformPlayer bufferRecording compact audioUrl={row.questionAudioUrl} audioLabel="question audio" />
                      )}
                      {row.questionText && <p>{pronounceableWords(row.questionText)}</p>}
                    </div>
                  )}
                </CollapsibleTealSection>
              )}

              {!row.communityResponsePrivate && <AudioWaveformPlayer
                bufferRecording
                taskCode={taskMeta.code}
                audioLabel={questionMedia || row.questionAudioUrl ? 'your recording' : 'recording'}
                audioUrl={row.audioUrl || (row.audioBase64
                  ? row.audioBase64.startsWith('data:') ? row.audioBase64 : `data:${row.audioMimeType || 'audio/webm'};base64,${row.audioBase64}`
                  : '')}
                waveformBars={row.waveformBars || null}
                durationLabel={row.duration}
                durationSeconds={row.durationSeconds || 0}
                isSilent={Boolean(row.isSilent || ((row.scores?.Speaking ?? 1) === 0 && !row.detectedTranscript))}
                speechText={row.detectedTranscript || row.plainTranscript || row.questionText || ''}
                seedKey={row.id || row.qid || ''}
              />}

              <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                <div className="bg-[#45d0c7] px-4 py-2 text-xs font-bold text-white flex items-center justify-between">
                  <span className="w-4" />
                  <span>{row.comparisonMode === 'word-order' ? 'Passage Comparison' : 'AI Speech to Text'}</span>
                  <Info className="w-4 h-4" />
                </div>

                <div className="p-4 text-xs sm:text-[13px] leading-relaxed text-slate-600 space-y-3">
                  {row.communityResponsePrivate ? <p>Response is private.</p> : (
                    <>
                      {row.detectedTranscript && !row.plainTranscript && (
                        <p>
                          {row.comparisonMode === 'word-order' && <span className="font-semibold">What you said </span>}
                          {pronounceableWords(row.detectedTranscript)}
                        </p>
                      )}

                      {row.speechTokens?.length > 0 && (
                        <>
                          {row.comparisonMode === 'word-order' && row.wordStats?.matched != null && (
                            <p className="font-semibold">{row.wordStats.matched} / {row.wordStats.total} words matched in order</p>
                          )}
                          <p className="flex flex-wrap gap-x-1.5 gap-y-1">
                            {row.speechTokens.map((tok, i) => (
                              <button
                                key={`${tok.index ?? i}-${tok.text}`}
                                type="button"
                                onClick={() => speakScoreWord(tok.text)}
                                className={`rounded px-0.5 hover:bg-slate-100 transition cursor-pointer ${
                                  tok.status === 'good'
                                    ? 'text-emerald-600 font-medium'
                                    : tok.status === 'avg'
                                    ? 'text-amber-500 font-medium'
                                    : 'text-rose-500 font-medium'
                                }`}
                              >
                                {tok.text}
                              </button>
                            ))}
                          </p>

                          <p className="text-right text-[11px] font-medium text-[#15a39b]">
                            Click a word to hear its pronunciation.
                          </p>

                          <div className="border-t border-slate-100 pt-2.5 flex flex-wrap items-center justify-between gap-3 text-[11px] font-semibold">
                            <span className="text-emerald-600">Good: {row.wordStats?.good ?? 0} words</span>
                            <span className="text-amber-500">Average: {row.wordStats?.avg ?? 0} word</span>
                            <span className="text-rose-500">Bad/Missed: {row.wordStats?.bad ?? 0} words</span>
                            {row.wordStats?.pauses && (
                              <span className="text-slate-700">Pauses: {row.wordStats.pauses}</span>
                            )}
                          </div>
                        </>
                      )}

                      {row.keywordTranscript && (
                        <div className="space-y-2">
                          <p>{renderHighlightedKeywords(row.keywordTranscript, row.keywords)}</p>
                          <div className="text-right">
                            <span className="text-[11px] font-medium underline text-slate-600">
                              Keywords
                            </span>
                          </div>
                        </div>
                      )}

                      {row.plainTranscript && <p>{pronounceableWords(row.plainTranscript)}</p>}
                    </>
                  )}
                </div>
              </div>

              {!row.communityResponsePrivate && row.aiFeedbackComment && !showFeedbackPanel && (
                <div className="flex justify-center pt-1">
                  <button
                    type="button"
                    onClick={() => setShowFeedbackPanel(true)}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#45d0c7] hover:bg-[#32b9b0] px-5 py-2.5 text-xs font-bold text-white shadow-xs transition cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>Generate AI Feedback</span>
                  </button>
                </div>
              )}

              {(row.communityResponsePrivate || (row.aiFeedbackComment && showFeedbackPanel)) && (
                <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                  <div className="bg-[#45d0c7] py-2 text-center text-xs font-bold text-white">
                    AI Feedback
                  </div>
                  <div className="p-4 space-y-1 text-xs">
                    {row.communityResponsePrivate ? <p className="text-slate-500">Feedback is private.</p> : (
                      <>
                        <p className="font-bold text-slate-800">Comment</p>
                        <p className="text-slate-500">{row.aiFeedbackComment}</p>
                      </>
                    )}
                  </div>
                </div>
              )}
            </>
          )}

          {taskMeta.modalType === 'writing' && <WritingScoreReview scoreLabels={taskMeta.scoreLabels} row={row} />}

          {taskMeta.modalType === 'choice' && (
            <ChoiceScoreReview review={row.choiceReview} scoreCards={row.scoreCards}
              questionAudioUrl={row.choiceReview.audioUrl || row.questionAudioUrl} responsePrivate={row.communityResponsePrivate} />
          )}

          {taskMeta.modalType === 'objective' && (
            <>
              <CollapsibleTealSection title="Question">
                {(row.audioDuration || row.questionAudioUrl) && (
                  <div className="mb-3">
                    <AudioWaveformPlayer
                      bufferRecording
                      compact
                      durationLabel={row.audioDuration}
                      audioUrl={row.questionAudioUrl || resolveQuestionPromptAudioUrl({
                        id: row.questionId || row.qid || row.id,
                        audioUrl: row.promptAudioUrl,
                        transcriptText: row.correctSentence || row.questionPassage || row.questionText,
                      })}
                      speechText={row.correctSentence || row.questionPassage || row.questionText}
                      audioLabel="question audio"
                    />
                  </div>
                )}

                {row.promptItems?.length > 0 && (
                  <ul className="space-y-2 text-sm text-slate-700">
                    {row.promptItems.map((line, index) => {
                      const labelEnd = line.indexOf('. ');
                      return (
                        <li key={index} className="whitespace-pre-wrap wrap-break-word">
                          {labelEnd >= 0 ? <><strong>{line.slice(0, labelEnd + 1)}</strong>{line.slice(labelEnd + 1)}</> : line}
                        </li>
                      );
                    })}
                  </ul>
                )}

                {row.questionPassage && <p>{row.questionPassage}</p>}
                {!row.promptItems?.length && !row.questionPassage && !row.questionSegments?.length && row.questionText && (
                  <QuestionPassage text={row.questionText} className="text-sm" />
                )}

                {row.questionSegments && (
                  <p className="leading-relaxed text-sm text-slate-700">
                    {row.questionSegments.map((seg, i) =>
                      seg.wrong ? (
                        <span key={i}>
                          <span className={seg.right ? '' : 'font-semibold text-rose-600'}>{seg.wrong}</span>
                          {seg.right && <strong className="text-slate-900"> ({seg.right})</strong>}
                        </span>
                      ) : (
                        <span key={i}>{seg.text}</span>
                      )
                    )}
                  </p>
                )}
              </CollapsibleTealSection>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div
                  className={`grid gap-3 ${
                    (row.scoreCards?.length || 1) > 1 ? 'grid-cols-2' : 'grid-cols-1'
                  }`}
                >
                  {(row.scoreCards || []).map((sc) => {
                    const st = getHeaderSkillStyle(sc.label);
                    return (
                      <ScoreRingCard
                        key={sc.label}
                        label={sc.label}
                        score={sc.score}
                        max={sc.max}
                        accentClass={st.bg}
                        ringColor={st.ring}
                      />
                    );
                  })}
                </div>
                <TimeTakenCard timeTaken={row.timeTaken} />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                  <div className="bg-[#45d0c7] py-1.5 text-center text-xs font-bold text-white">
                    Correct Answer
                  </div>
                  <div className="p-5 flex items-center justify-center min-h-[110px]">
                    {row.correctOrder ? (
                      <ol aria-label="Correct paragraph order" className="flex flex-wrap justify-center gap-2">
                        {row.correctOrder.map((letter) => (
                          <li
                            key={letter}
                            className="grid size-10 place-items-center rounded-lg bg-emerald-100 text-sm font-bold text-emerald-900"
                          >
                            {letter}
                          </li>
                        ))}
                      </ol>
                    ) : (
                      <ul className="space-y-1 text-xs font-semibold text-emerald-700 list-disc">
                        {(row.correctList || []).map((word, idx) => (
                          <li key={idx}>{word}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                  <div className="bg-[#45d0c7] py-1.5 text-center text-xs font-bold text-white">
                    User&apos;s Response
                  </div>
                  <div className="p-5 flex items-center justify-center min-h-[110px]">
                    {row.communityResponsePrivate || (!row.userOrder && !row.userList) ? (
                      <p className="text-sm text-slate-500">{row.communityResponsePrivate ? 'Response is private.' : 'Response unavailable for this attempt.'}</p>
                    ) : row.userOrder ? (
                      <ol aria-label="Submitted paragraph order" className="flex w-full justify-center gap-1.5 py-2 sm:gap-2.5">
                        {row.userOrder.map((letter, idx) => {
                          const pair = row.pairStatuses?.[idx - 1];
                          return (
                            <li key={`${letter}-${idx}`} className="relative grid h-10 min-w-0 basis-10 place-items-center rounded-lg border border-teal-300 bg-teal-50 text-sm font-bold text-teal-800">
                              {pair && (
                                <span role="img" aria-label={`${row.userOrder[idx - 1]} and ${letter}: ${pair === 'good' ? 'correct pair' : 'incorrect pair'}`}
                                  className={`absolute right-0 w-[calc(200%+0.375rem)] border-t-2 sm:w-[calc(200%+0.625rem)] ${idx % 2 ? '-top-2' : '-bottom-2'} ${pair === 'good' ? 'border-emerald-500' : 'border-dashed border-rose-500'}`} />
                              )}
                              {letter}
                            </li>
                          );
                        })}
                      </ol>
                    ) : (
                      <ul className="space-y-1 text-xs font-semibold list-disc">
                        {(row.userList || []).map((entry, idx) => (
                          <li
                            key={idx}
                            className={entry.correct ? 'text-emerald-700' : 'text-rose-500'}
                          >
                            {entry.word}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              </div>
            </>
          )}

          {taskMeta.modalType === 'dictation' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {(row.scoreCards || []).map((sc) => {
                  const st = getHeaderSkillStyle(sc.label);
                  return (
                    <ScoreRingCard
                      key={sc.label}
                      label={sc.label}
                      score={sc.score}
                      max={sc.max}
                      accentClass={st.bg}
                      ringColor={st.ring}
                    />
                  );
                })}
                <TimeTakenCard timeTaken={row.timeTaken} />
              </div>

              <CollapsibleTealSection title="Question">
                <AudioWaveformPlayer
                  bufferRecording
                  compact
                  durationLabel={row.audioDuration}
                  audioUrl={row.questionAudioUrl || resolveQuestionPromptAudioUrl({
                    id: row.questionId || row.qid || row.id,
                    audioUrl: row.promptAudioUrl,
                    transcriptText: row.correctSentence || row.questionPassage || row.questionText,
                  })}
                  speechText={row.correctSentence || row.questionPassage || row.questionText}
                  audioLabel="question audio"
                />
              </CollapsibleTealSection>

              <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                <div className="bg-[#45d0c7] py-1.5 text-center text-xs font-bold text-white">
                  Correct Answer
                </div>
                <div className="p-4 text-xs sm:text-[13px] text-slate-700 font-medium">
                  {row.correctSentence}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                <div className="grid grid-cols-2 text-xs font-bold border-b border-slate-200">
                  <button
                    type="button"
                    onClick={() => setDictationTab('your')}
                    className={`py-2 transition cursor-pointer ${
                      dictationTab === 'your'
                        ? 'bg-[#45d0c7] text-white'
                        : 'bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    Your Response
                  </button>
                  <button
                    type="button"
                    onClick={() => setDictationTab('analyzed')}
                    className={`py-2 transition cursor-pointer ${
                      dictationTab === 'analyzed'
                        ? 'bg-[#45d0c7] text-white'
                        : 'bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    Analyzed Response
                  </button>
                </div>

                <div className="p-4 space-y-3 text-xs sm:text-[13px]">
                  {row.communityResponsePrivate || !(dictationTab === 'your' ? row.userResponseText : row.analyzedTokens?.length) ? (
                    <p className="text-slate-500">{row.communityResponsePrivate ? 'Response is private.' : 'Response unavailable for this attempt.'}</p>
                  ) : dictationTab === 'your' ? (
                    <p className="text-slate-700">{row.userResponseText}</p>
                  ) : (
                    <>
                      <p className="space-x-1.5">
                        {(row.analyzedTokens || []).map((tok, idx) => (
                          <span
                            key={idx}
                            className={
                              tok.status === 'correct'
                                ? 'text-emerald-600 font-medium'
                                : tok.status === 'missed'
                                ? 'text-indigo-600 font-medium'
                                : 'text-amber-500 font-semibold'
                            }
                          >
                            {tok.text}
                          </span>
                        ))}
                      </p>
                      <div className="border-t border-slate-100 pt-2.5 flex flex-wrap items-center justify-between gap-3 text-[11px] font-semibold">
                        <span className="text-emerald-600">Correct Words</span>
                        <span className="text-indigo-600">Missed Words</span>
                        <span className="text-amber-500">Misspelled / Extra Words</span>
                      </div>
                    </>
                  )}
                </div>
              </div>

              <CollapsibleTealSection title="Suggestions" defaultOpen>
                <p className="whitespace-pre-line font-semibold text-slate-700">
                  {row.communityResponsePrivate ? 'Feedback is private.' : row.suggestions || row.aiFeedbackComment || 'Feedback unavailable for this attempt.'}
                </p>
              </CollapsibleTealSection>
            </>
          )}
          {children}
        </div>
      </div>
    </div>,
    document.body,
  );
}
