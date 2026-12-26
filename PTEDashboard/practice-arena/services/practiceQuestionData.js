import { getEssayQuestionText, isWriteEssayTask } from '../../../backend/modules/question-bank/essayQuestion.js';
import { readPracticePassage } from '../../../backend/modules/question-bank/questionPassage.js';
import { getOptionalQuestionMediaTypes } from '../../../backend/modules/question-bank/questionVisuals.js';
import { parseJsonColumn } from '../../../backend/shared/jsonUtils.js';
import { parseQuestionReference } from '../../../backend/shared/questionReference.js';
import { evaluateQuestionReadiness, resolvePracticeTask } from '../practiceTaskCatalog.js';

const DIFFICULTY_LABELS = new Map([['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Difficult'], ['difficult', 'Difficult']]);

function cleanText(value) {
  return typeof value === 'string' ? value.trim() : '';
}

export function mapPracticeQuestion(item, { skill, taskSlug }, includeDetails = false) {
  const databaseId = Number(item?.id);
  const title = cleanText(item?.title);
  if (!/^\d+$/.test(String(item?.id)) || !Number.isSafeInteger(databaseId) || databaseId < 1 || (!includeDetails && !title)) {
    throw new Error('The practice question response was incomplete.');
  }
  const mediaTypes = getOptionalQuestionMediaTypes(skill, taskSlug);
  const isEssay = isWriteEssayTask(skill, taskSlug);
  const mediaKind = item.mediaKind || (item.videoUrl ? 'video' : item.imageUrl ? 'image' : 'audio');
  const { promptDocument, promptText } = includeDetails
    ? readPracticePassage(item.promptDocument, item.promptText)
    : { promptText: cleanText(item.promptText) };
  const savedAnswer = includeDetails ? parseJsonColumn(item.modelAnswer) : null;
  const modelAnswer = savedAnswer && typeof savedAnswer === 'object' && !Array.isArray(savedAnswer) ? savedAnswer : null;
  return {
    id: cleanText(item.questionCode) || String(item.id),
    dbId: item.id,
    questionCode: item.questionCode,
    skill,
    taskSlug,
    title,
    difficulty: DIFFICULTY_LABELS.get(item.difficulty) ?? null,
    prediction: Boolean(item.isPrediction),
    newPrediction: Boolean(item.isPrediction),
    isNew: true,
    fromDatabase: true,
    practicedCount: item.practicedCount ?? 0,
    appearedCount: item.appearedCount ?? 0,
    contentSnippet: isEssay ? getEssayQuestionText({ title, promptText }) : promptText,
    imageType: item.imageType ?? null,
    ...(mediaTypes && { questionType: mediaTypes[mediaKind] }),
    ...(includeDetails && {
      promptDocument,
      transcriptText: isEssay ? '' : cleanText(item.transcriptText),
      audioUrl: cleanText(item.audioUrl),
      imageUrl: cleanText(item.imageUrl),
      videoUrl: cleanText(item.videoUrl),
      voiceAgent: cleanText(modelAnswer?.voiceAgent),
      modelAnswer,
    }),
    bookmarked: false,
  };
}

export function readPracticeQuestionData(item, scope, reference = '') {
  if (item === null) return null;
  if (item?.skill !== scope.skill || item?.taskSlug !== scope.taskSlug) {
    throw new Error('The practice question response was incomplete.');
  }
  const question = mapPracticeQuestion(item, scope, true);
  const requested = String(reference).trim().replace(/^#/, '').toLowerCase();
  if (requested && question.id.toLowerCase() !== requested) {
    const parsed = parseQuestionReference(requested);
    if (!parsed || parsed.id !== Number(question.dbId) ||
        (parsed.taskKeys.length && !parsed.taskKeys.includes(`${scope.skill}/${scope.taskSlug}`))) {
      throw new Error('The practice response did not match the selected question.');
    }
  }
  const task = resolvePracticeTask(scope.skill, scope.taskSlug, scope.track === 'core');
  const readiness = evaluateQuestionReadiness(task, question);
  if (!readiness.ready) throw new Error(readiness.reason);
  return question;
}
