import { MOCK_DIFFICULTY_LABELS } from '../../shared/mockTestPlans.js';
import { findPracticeTaskMeta } from '../../shared/practiceTasksMeta.js';
import { getPredictionCalendar, isReportedPrediction, normalizePredictionMonth } from '../../shared/predictionCalendar.js';
import { listAppearanceSignals } from '../practice/questionAppearances.model.js';
import { getEssayQuestionText, isWriteEssayTask } from '../question-bank/essayQuestion.js';
import { evaluateQuestionReadiness } from '../question-bank/practiceQuestionReadiness.js';
import { listMockQuestionDetails, listMockQuestionPool, listMockQuestionPredictionFlags } from '../question-bank/questionBank.model.js';
import { getOptionalQuestionMediaTypes } from '../question-bank/questionVisuals.js';
import { organizeMockQuestions, selectMockQuestions } from './mockTestSelection.js';

export async function getEligibleMockQuestions(track, ids) {
  const rows = await listMockQuestionDetails(track, ids);
  return new Map(rows.filter((row) => {
    if (!row.questionCode || !row.title?.trim()) return false;
    const { skill, taskSlug, audioUrl, videoUrl, modelAnswer } = row;
    const meta = findPracticeTaskMeta(skill, taskSlug);
    if (meta.skill !== skill || meta.slug !== taskSlug) return false;
    const task = {
      ...meta,
      hasAudioPrompt: meta.supportsAudio,
      hasImagePrompt: meta.supportsImage,
      hasDropdownBlanks: meta.editorMode === 'blanks-dropdown',
      hasDragDropBlanks: meta.editorMode === 'blanks-dragdrop',
      hasOptionalQuestionVisuals: Boolean(getOptionalQuestionMediaTypes(skill, taskSlug)),
    };
    if (task.hasAudioPrompt && !audioUrl?.trim() && !(task.hasOptionalQuestionVisuals && videoUrl?.trim())) return false;
    const isEssay = isWriteEssayTask(skill, taskSlug);
    const question = {
      ...row,
      contentSnippet: isEssay ? getEssayQuestionText(row) : row.promptText,
      transcriptText: isEssay ? '' : row.transcriptText,
      modelAnswer: modelAnswer && typeof modelAnswer === 'object' && !Array.isArray(modelAnswer) ? modelAnswer : null,
    };
    return evaluateQuestionReadiness(task, question).ready;
  }).map((row) => [Number(row.id), { ...row, ...mockQuestionReference(row) }]));
}

export function mockQuestionReference(row) {
  const { id, questionCode, title, skill, taskSlug, difficulty, isPrediction } = row;
  return { id: Number(id), questionCode, title, skill, taskSlug, isPrediction: Boolean(isPrediction),
    difficulty: Object.hasOwn(MOCK_DIFFICULTY_LABELS, difficulty) ? difficulty : null };
}

export async function withCurrentMockPredictions(draft) {
  const ids = draft.questions.map(({ id }) => Number(id));
  const rows = await listMockQuestionPredictionFlags(draft.track, ids).catch(() => []);
  const current = new Map(rows.map(({ id, isPrediction }) => [Number(id), Boolean(isPrediction)]));
  return {
    ...draft,
    questions: draft.questions.map((question) => ({
      ...question, isPrediction: current.get(Number(question.id)) ?? Boolean(question.isPrediction),
    })),
  };
}

export async function generateMockSections({ track, plan, difficulty, difficultyMix, avoid, prefer, questionPool, catalogKind = 'preset' }) {
  const isPrediction = catalogKind === 'prediction';
  const dates = getPredictionCalendar();
  const [rows, appearances] = await Promise.all([
    questionPool ?? listMockQuestionPool(track, { includePrediction: isPrediction }),
    isPrediction ? listAppearanceSignals({ track }, { recentOnly: true, dates }) : null,
  ]);
  let pool = rows.map((row) => ({ ...row, id: Number(row.id) }));
  const predictionSignals = new Map();
  if (isPrediction) {
    for (const { id, isPrediction: tagged, predictionMonth } of pool) {
      const signal = appearances.get(id);
      const manual = Boolean(tagged) && normalizePredictionMonth(predictionMonth) === dates.month;
      const recent = isReportedPrediction(signal);
      if (manual || recent) predictionSignals.set(id, {
        manual, recent, weight: (manual ? 5 : 0) + (recent ? signal.recentReporters + signal.weeklyReporters : 0),
      });
    }
  }
  const verified = new Map();
  for (;;) {
    const result = selectMockQuestions(plan, pool, difficulty, { avoid, prefer, predictionSignals, difficultyMix });
    if (!result.questions) return result;

    const unchecked = result.questions.filter(({ id }) => !verified.has(id));
    const details = unchecked.length ? await getEligibleMockQuestions(track, unchecked.map(({ id }) => id)) : new Map();
    const outdated = new Set();
    for (const { id, skill, taskSlug, difficulty } of unchecked) {
      const current = details.get(id);
      if (current?.skill === skill && current.taskSlug === taskSlug && current.difficulty === difficulty) verified.set(id, current);
      else outdated.add(id);
    }
    const selected = result.questions.map(({ id }) => verified.get(id)).filter(Boolean);
    const identities = new Set();
    for (const row of selected) {
      const identity = JSON.stringify([row.skill, row.taskSlug, row.questionCode.toLowerCase()]);
      if (identities.has(identity)) outdated.add(row.id);
      identities.add(identity);
    }
    if (!outdated.size) {
      const selectedSignals = selected.map(({ id }) => predictionSignals.get(id)).filter(Boolean);
      return {
        sections: organizeMockQuestions(plan, selected),
        targetAdjusted: result.targetAdjusted,
        ...(isPrediction && { predictionCoverage: {
          month: dates.month,
          count: selectedSignals.length,
          manual: selectedSignals.filter(({ manual }) => manual).length,
          recent: selectedSignals.filter(({ recent }) => recent).length,
        } }),
      };
    }
    pool = pool.filter(({ id }) => !outdated.has(id));
  }
}

export function validateMockDraftSelection(plan, questions, complete = false) {
  const eligible = new Set(plan.sections.flatMap(({ skill, tasks }) => tasks.map(({ taskSlug }) => `${skill}/${taskSlug}`)));
  const used = new Set();
  const seen = new Set();
  for (const question of questions) {
    if (!question) return null;
    const task = `${question.skill}/${question.taskSlug}`;
    if (!eligible.has(task)) return null;
    used.add(task);
    const identity = JSON.stringify([question.skill, question.taskSlug, question.questionCode.toLowerCase()]);
    if (seen.has(identity)) return null;
    seen.add(identity);
  }
  return !complete || used.size === eligible.size ? questions : null;
}
