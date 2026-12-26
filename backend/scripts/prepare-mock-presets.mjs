import { closeDatabasePool } from '../config/database.js';
import { getMockPresetPlans } from '../shared/mockPresetPlans.js';
import { getMockTiming } from '../shared/mockTestTiming.js';
import { listMockQuestionPool } from '../modules/question-bank/questionBank.model.js';
import { withMockMedia } from '../modules/mock-tests/mockExamMedia.js';
import { getPublishedMock, insertPublishedPreset, listMockDrafts, revisePublishedPreset } from '../modules/mock-tests/mockTestDrafts.model.js';
import { generateMockSections, getEligibleMockQuestions, mockQuestionReference, validateMockDraftSelection } from '../modules/mock-tests/mockTestDrafts.service.js';
import { countMockDifficulties } from '../modules/mock-tests/mockTestSelection.js';

// Omit --publish for a dry run. The update flags only revise the corresponding starter preset versions.
const publish = process.argv.includes('--publish');
const updateTiming = process.argv.includes('--update-timing');
const updateMix = process.argv.includes('--update-mix');
const targetRevision = updateMix ? 2 : updateTiming ? 1 : 0;

async function prepareQuestions(preset, previous, questionPool, avoid) {
  if (previous && !updateMix && previous.questions.length === preset.questionCount) return previous.questions;

  const oldPositions = new Map(previous?.questions.map((question, index) => [question.id, index]));
  const { track, plan, difficulty } = preset;
  const selection = await generateMockSections({ track, plan, difficulty, avoid, prefer: new Set(oldPositions.keys()), questionPool });
  if (!selection.sections) {
    const reason = selection.shortages?.map(({ title, required, available }) => `${title} ${available}/${required}`).join(', ') ?? 'difficulty mix unavailable';
    throw new Error(reason);
  }
  const previousPosition = ({ id }) => oldPositions.get(id) ?? Infinity;
  const ids = selection.sections.flatMap(({ tasks }) => tasks.flatMap(({ questions }) =>
    questions.toSorted((left, right) => previousPosition(left) - previousPosition(right)).map(({ id }) => id)));
  const eligible = await getEligibleMockQuestions(track, ids);
  const questions = validateMockDraftSelection(plan, ids.map((id) => eligible.get(id)), true);
  if (!questions || questions.length !== plan.questionCount) throw new Error('Question Bank changed while preparing this preset.');
  return questions.map((question) => {
    const old = previous?.questions[oldPositions.get(question.id)];
    return old?.skill === question.skill && old.taskSlug === question.taskSlug && old.difficulty === question.difficulty ? old : question;
  });
}

try {
  const existing = new Map((await listMockDrafts()).map((draft) => [draft.blueprintCode, draft]));
  for (const track of ['core', 'academic']) {
    const presets = getMockPresetPlans(track).filter(({ blueprintCode }) => {
      const draft = existing.get(blueprintCode);
      return !draft || (targetRevision > 0 && draft.isPublished && Number(draft.revision) === targetRevision);
    });
    if (!presets.length) continue;
    let questionPool;
    const avoid = new Set();
    for (const preset of presets) {
      try {
        const draft = existing.get(preset.blueprintCode);
        const previous = draft ? await getPublishedMock(preset.blueprintCode) : null;
        if (draft && !previous) continue;
        if (updateMix || previous?.questions.length !== preset.questionCount) questionPool ??= await listMockQuestionPool(track);
        const questions = await prepareQuestions(preset, previous, questionPool, avoid);
        const { durationMinutes } = getMockTiming(track, preset.mode, questions);
        const values = { ...preset, durationMinutes, questions: questions.map(mockQuestionReference) };
        const written = await withMockMedia(questions, () => {
          if (!publish) return false;
          return previous ? revisePublishedPreset(values, questions, targetRevision) : insertPublishedPreset(values, questions);
        });
        for (const { id } of questions) avoid.add(id);
        const { easy, medium, hard } = countMockDifficulties(questions);
        console.log(`${written ? 'Published' : publish ? 'Skipped' : 'Ready'} ${preset.title} (${questions.length} questions, ${durationMinutes} min, ${easy} Easy / ${medium} Medium / ${hard} Difficult)`);
      } catch (error) {
        console.error(`${preset.title}: ${error.message}`);
        process.exitCode = 1;
      }
    }
  }
} finally {
  await closeDatabasePool();
}
