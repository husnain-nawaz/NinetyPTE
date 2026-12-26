import { MOCK_DIFFICULTY_LABELS, hasMockDifficultyMix } from '../../shared/mockTestPlans.js';
import { findPracticeTaskMeta } from '../../shared/practiceTasksMeta.js';
import { getEssayQuestionText, isWriteEssayTask } from '../question-bank/essayQuestion.js';
import { evaluateQuestionReadiness } from '../question-bank/practiceQuestionReadiness.js';
import { listMockQuestionDetails, listMockQuestionPool } from '../question-bank/questionBank.model.js';
import { getOptionalQuestionMediaTypes } from '../question-bank/questionVisuals.js';
import { countMockDifficulties, organizeMockQuestions, selectMockQuestions } from './mockTestSelection.js';

export async function getEligibleMockQuestions(track, ids) {
  const rows = await listMockQuestionDetails(track, ids);
  return new Map(rows.filter((row) => {
    if (!row.questionCode || !row.title?.trim() || !Object.hasOwn(MOCK_DIFFICULTY_LABELS, row.difficulty)) return false;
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
  }).map((row) => [Number(row.id), { ...row, id: Number(row.id) }]));
}

export async function generateMockSections({ track, plan, difficulty, avoid }) {
  let pool = (await listMockQuestionPool(track)).map((row) => ({ ...row, id: Number(row.id) }));
  const verified = new Map();
  for (;;) {
    const result = selectMockQuestions(plan, pool, difficulty, { avoid });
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
    if (!outdated.size) return { sections: organizeMockQuestions(plan, selected) };
    pool = pool.filter(({ id }) => !outdated.has(id));
  }
}

export function validateMockDraftSelection(plan, questions, difficulty) {
  const seen = new Set();
  for (const question of questions) {
    if (!question) return null;
    const identity = JSON.stringify([question.skill, question.taskSlug, question.questionCode.toLowerCase()]);
    if (seen.has(identity)) return null;
    seen.add(identity);
  }
  if (!hasMockDifficultyMix(countMockDifficulties(questions), difficulty)) return null;
  return organizeMockQuestions(plan, questions);
}
