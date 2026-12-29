import { findPracticeTaskMeta } from '../../shared/practiceTasksMeta.js';
import { MOCK_SKILL_CODES, MOCK_SKILLS } from '../../shared/mockTestPlans.js';
import { getScoringRule } from '../../shared/scoring/index.js';
import { DROPDOWN_TASK, readDropdownQuestion } from '../question-bank/dropdownBlanks.js';
import { DRAG_DROP_TASK, readDragDropQuestion } from '../question-bank/dragDropBlanks.js';
import { getEssayQuestionText, isWriteEssayTask } from '../question-bank/essayQuestion.js';
import { buildHiwSpokenTranscript, isHighlightIncorrectTask, readHighlightIncorrectQuestion } from '../question-bank/highlightIncorrect.js';
import { getListeningChoiceStem, isListeningChoiceWithStem, isStemlessListeningChoice } from '../question-bank/mcqOptions.js';
import { readPracticePassage } from '../question-bank/questionPassage.js';
import { getCorrectParagraphIds, getReorderParagraphs, REORDER_TASK } from '../question-bank/reorderParagraphs.js';
import { buildTypedBlanksTranscript, isListeningTypedBlanks, readTypedBlanksQuestion, typedBlanksQuestionError } from '../question-bank/typedBlanks.js';
import { isWriteFromDictationTask, readWriteFromDictationQuestion } from '../question-bank/writeFromDictation.js';

export const hasMockResponse = (value) => Boolean(value?.audioBase64 || value?.recordingUrl || value?.responseText?.trim() ||
  value?.selectedChoices?.length || value?.highlightedWords?.length || value?.reorderTargetIds?.length ||
  Object.values(value?.dropdownSelections ?? value?.blankSelections ?? {}).some((text) => text.trim()));

export function publicMockQuestion(question, index) {
  const { skill, taskSlug, audioUrl, videoUrl, imageUrl, modelAnswer, promptText = '', promptDocument, transcriptText } = question;
  const task = findPracticeTaskMeta(skill, taskSlug);
  let passage = task.supportsAudio && !['respond-to-a-situation', 'fill-in-the-blanks', 'highlight-incorrect-words'].includes(taskSlug)
    ? '' : promptText || (['read-aloud', 'respond-to-a-situation'].includes(taskSlug) ? transcriptText : '');
  const item = { index, skill, taskSlug, taskTitle: task.title, audioUrl, videoUrl, imageUrl, editorMode: task.editorMode };
  if (taskSlug === DROPDOWN_TASK) {
    const dropdown = readDropdownQuestion(promptText, modelAnswer);
    passage = dropdown.text;
    item.dropdown = dropdown.blanks.map(({ id, options }) => ({ id, options }));
  }
  if (skill === 'reading' && taskSlug === DRAG_DROP_TASK) {
    const blanks = readDragDropQuestion(promptText, modelAnswer);
    passage = blanks.text;
    item.choices = [...blanks.choices].sort((a, b) => a.localeCompare(b));
  }
  if (skill === 'listening' && task.editorMode === 'blanks-typed') passage = readTypedBlanksQuestion(promptText, modelAnswer).text;
  if (taskSlug === 'highlight-incorrect-words') item.tokens = readHighlightIncorrectQuestion(promptText, modelAnswer).tokens;
  if (Array.isArray(modelAnswer?.mcqOptions)) {
    item.options = modelAnswer.mcqOptions.map(({ id, label }) => ({ id, label }));
    item.stem = skill === 'reading' ? modelAnswer.stem : isStemlessListeningChoice(skill, taskSlug) ? '' : getListeningChoiceStem(modelAnswer, promptText);
  }
  if (taskSlug === REORDER_TASK) {
    const paragraphs = getReorderParagraphs(modelAnswer);
    const correct = getCorrectParagraphIds(paragraphs);
    const ordered = paragraphs.map(({ id, text }) => ({ id, text })).sort((a, b) => a.id.localeCompare(b.id));
    if (ordered.every(({ id }, offset) => id === correct[offset])) ordered.push(ordered.shift());
    item.paragraphs = ordered;
  }
  if (isWriteEssayTask(skill, taskSlug)) passage = getEssayQuestionText(question);
  return { ...item, passage, promptDocument: passage && passage === promptText ? promptDocument : null };
}

function readAudioScript(question) {
  const { skill, taskSlug, modelAnswer, promptDocument } = question;
  const savedText = question.transcriptText?.trim();
  const transcript = readPracticePassage(modelAnswer?.transcriptDocument, savedText);
  if (savedText && savedText !== transcript.promptText) return { text: savedText };
  if (transcript.promptText) return { text: transcript.promptText, document: transcript.promptDocument };

  const promptText = question.promptText?.trim() || '';
  if (isWriteFromDictationTask(skill, taskSlug)) {
    const { sentence } = readWriteFromDictationQuestion({ promptText, modelAnswer });
    return sentence ? { text: sentence } : null;
  }
  if (isListeningTypedBlanks(skill, taskSlug)) {
    const blanks = readTypedBlanksQuestion(promptText, modelAnswer);
    return typedBlanksQuestionError(blanks) ? null : { text: buildTypedBlanksTranscript(blanks.text, blanks.answers) };
  }
  if (isHighlightIncorrectTask(skill, taskSlug)) {
    const { tokens, targets } = readHighlightIncorrectQuestion(promptText, modelAnswer);
    const storedTargets = modelAnswer?.highlightIncorrectWords;
    const targetCount = storedTargets?.targets?.length || storedTargets?.incorrect?.length;
    return targets.length && targets.length === targetCount && targets.every(({ right }) => right)
      ? { text: buildHiwSpokenTranscript(tokens, targets) } : null;
  }

  const stem = modelAnswer?.stem?.trim();
  const isLegacyListeningPassage = isListeningChoiceWithStem(skill, taskSlug) && stem && stem !== promptText;
  if (skill === 'speaking' || taskSlug === 'summarize-spoken-text' ||
      isStemlessListeningChoice(skill, taskSlug) || isLegacyListeningPassage) {
    const passage = readPracticePassage(promptDocument, promptText);
    if (passage.promptText) return { text: passage.promptText, document: passage.promptDocument };
  }
  return null;
}

export function staffMockQuestionPreview(question, index) {
  const item = publicMockQuestion(question, index);
  const { supportsAudio } = findPracticeTaskMeta(item.skill, item.taskSlug);
  if (item.audioUrl || (supportsAudio && item.videoUrl)) item.audioScript = readAudioScript(question);
  return item;
}

export function buildManagedMockReport(run, exam, responses) {
  const byOrdinal = new Map(responses.map((answer) => [answer.ordinal, answer]));
  const pending = [];
  const targets = exam.skillSection === 'all' ? Object.keys(MOCK_SKILLS) : [exam.skillSection];
  const results = exam.questions.map((question, index) => {
    const answer = byOrdinal.get(index);
    const result = answer?.result;
    if (answer && !result) pending.push(index);
    const task = findPracticeTaskMeta(question.skill, question.taskSlug);
    const rule = getScoringRule(exam.track, question.skill, question.taskSlug);
    const skillPills = answer && !result ? [] : rule.skills.map((key) => ({
      key, max: 90,
      score: key === 'R' && result?.readingScore != null ? result.readingScore : result?.overallScore ?? 0,
    }));
    return {
      id: question.id, code: task.code, slug: task.slug, skillGroup: MOCK_SKILLS[question.skill],
      title: question.title, skillPills, scoredSkills: rule.skills, isAttempted: Boolean(answer),
      feedbackSummary: result?.feedbackSummary, timeSpentSeconds: answer?.timeSpentSeconds ?? 0,
      ...(answer?.recordingUrl && { audioUrl: answer.recordingUrl, audioDurationSeconds: answer.recordingDurationSeconds }),
    };
  });
  const scores = Object.fromEntries(Object.keys(MOCK_SKILLS).map((skill) => {
    const values = results.flatMap(({ skillPills }) => skillPills.filter(({ key }) => key === MOCK_SKILL_CODES[skill]).map(({ score }) => score));
    return [skill, targets.includes(skill) && values.length ? Math.max(10, Math.round(values.reduce((sum, value) => sum + value, 0) / values.length)) : null];
  }));
  const scored = Object.values(scores).filter((score) => score !== null);
  return {
    id: `managed-${run.id}`, testId: exam.blueprintCode, title: exam.title,
    mode: exam.mode === 'timed_sectional' ? 'timed' : exam.mode, skill: MOCK_SKILLS[exam.skillSection] ?? 'All',
    trackLabel: exam.track === 'core' ? 'PTE Core' : 'PTE Academic', isCore: exam.track === 'core',
    elapsedSeconds: run.elapsed_seconds, totalAllowedSeconds: run.expires_at ? exam.durationMinutes * 60 : null,
    completedAt: run.completed_at, isManaged: true, pending, questionResults: results,
    overall: scored.length ? Math.round(scored.reduce((sum, score) => sum + score, 0) / scored.length) : null, ...scores,
  };
}
