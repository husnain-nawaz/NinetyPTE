import { closeDatabasePool } from '../config/database.js';
import { getMockPresetPlans } from '../shared/mockPresetPlans.js';
import { listMockQuestionPool } from '../modules/question-bank/questionBank.model.js';
import { withMockMedia } from '../modules/mock-tests/mockExamMedia.js';
import { insertPublishedPreset, listMockDrafts } from '../modules/mock-tests/mockTestDrafts.model.js';
import { generateMockSections, getEligibleMockQuestions, validateMockDraftSelection } from '../modules/mock-tests/mockTestDrafts.service.js';

// Run without --publish to validate the configured bank without publishing tests.
const publish = process.argv.includes('--publish');
try {
  const existing = new Set((await listMockDrafts()).map(({ blueprintCode }) => blueprintCode));
  for (const track of ['core', 'academic']) {
    const presets = getMockPresetPlans(track).filter(({ blueprintCode }) => !existing.has(blueprintCode));
    if (!presets.length) continue;
    const questionPool = await listMockQuestionPool(track);
    const avoid = new Set();
    for (const preset of presets) {
      try {
        const { plan, difficulty } = preset;
        const selection = await generateMockSections({ track, plan, difficulty, avoid, questionPool });
        if (!selection.sections) {
          const reason = selection.shortages?.map(({ title, required, available }) => `${title} ${available}/${required}`).join(', ') ?? 'difficulty mix unavailable';
          throw new Error(reason);
        }
        const references = selection.sections.flatMap(({ tasks }) => tasks.flatMap((task) => task.questions));
        const ids = references.map(({ id }) => id);
        const eligible = await getEligibleMockQuestions(track, ids);
        const questions = validateMockDraftSelection(plan, ids.map((id) => eligible.get(id)), true);
        if (!questions || questions.length !== plan.questionCount) throw new Error('Question Bank changed while preparing this preset.');
        const inserted = await withMockMedia(questions, () => publish && insertPublishedPreset({ ...preset, questions: references }, questions));
        for (const id of ids) avoid.add(id);
        console.log(`${inserted ? 'Published' : publish ? 'Already exists' : 'Ready'} ${preset.title} (${questions.length})`);
      } catch (error) {
        console.error(`${preset.title}: ${error.message}`);
        process.exitCode = 1;
      }
    }
  }
} finally {
  await closeDatabasePool();
}
