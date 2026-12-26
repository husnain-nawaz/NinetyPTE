import assert from 'node:assert/strict';
import test from 'node:test';
import { getMockPresetPlans } from '../../shared/mockPresetPlans.js';
import { matchesMockCatalogKind } from '../../shared/mockCatalogKinds.js';
import { getMockTestPlan } from '../../shared/mockTestPlans.js';

test('both tracks have ten distinct full lengths and a preset for every sectional skill and mode', () => {
  const ids = new Set();
  for (const [track, min, max] of [['core', 56, 65], ['academic', 65, 75]]) {
    const presets = getMockPresetPlans(track);
    const full = presets.filter(({ mode }) => mode === 'full');
    assert.equal(full.length, 10);
    assert.equal(new Set(full.map(({ questionCount }) => questionCount)).size, 10);
    assert.equal(full[0].questionCount, min);
    assert.equal(full.at(-1).questionCount, max);
    for (const mode of ['sectional', 'timed_sectional']) {
      assert.equal(new Set(presets.filter((preset) => preset.mode === mode).map(({ skillSection }) => skillSection)).size, 4);
    }
    for (const preset of presets) {
      assert(!ids.has(preset.blueprintCode));
      ids.add(preset.blueprintCode);
      const base = getMockTestPlan(track, preset.mode, preset.skillSection);
      const tasks = (plan) => plan.sections.flatMap(({ tasks: sectionTasks }) => sectionTasks);
      assert.deepEqual(tasks(preset.plan).map(({ taskSlug }) => taskSlug), tasks(base).map(({ taskSlug }) => taskSlug));
      assert(tasks(preset.plan).every(({ count }) => count > 0));
      assert.equal(tasks(preset.plan).reduce((sum, { count }) => sum + count, 0), preset.questionCount);
    }
  }
});

test('Prediction MT and Preset MT filters can show either or both categories', () => {
  assert(matchesMockCatalogKind('prediction', { prediction: true, preset: false }));
  assert(!matchesMockCatalogKind('preset', { prediction: true, preset: false }));
  assert(matchesMockCatalogKind('preset', { prediction: false, preset: true }));
  assert(!matchesMockCatalogKind('prediction', { prediction: false, preset: true }));
  assert(matchesMockCatalogKind('preset', { prediction: true, preset: true }));
  assert(matchesMockCatalogKind('prediction', { prediction: true, preset: true }));
});
