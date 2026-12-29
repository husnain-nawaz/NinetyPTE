import { hasMockDifficultyMix, MAX_AUTOMATIC_HARD_PERCENT, MOCK_DIFFICULTY_MIXES } from '../../shared/mockTestPlans.js';

const levels = Object.keys(MOCK_DIFFICULTY_MIXES);
const taskKey = (skill, taskSlug) => `${skill}/${taskSlug}`;

export function countMockDifficulties(questions) {
  const counts = { easy: 0, medium: 0, hard: 0 };
  for (const { difficulty } of questions) counts[difficulty] += 1;
  return counts;
}

function shuffle(items, random) {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1));
    [result[index], result[swap]] = [result[swap], result[index]];
  }
  return result;
}

function distance(counts, total, mix) {
  return levels.reduce((sum, level) => sum + (counts[level] - total * mix[level] / 100) ** 2, 0);
}

function taskOptions(task, mix, random, predictionSignals) {
  const { count, pools } = task;
  const qualifying = levels.map((level) => pools[level].filter(({ id }) => predictionSignals.has(id)).length);
  const options = [];
  for (let easy = 0; easy <= Math.min(count, pools.easy.length); easy += 1) {
    for (let hard = 0; hard <= Math.min(count - easy, pools.hard.length); hard += 1) {
      const medium = count - easy - hard;
      if (medium > pools.medium.length) continue;
      const counts = { easy, medium, hard };
      const predicted = levels.reduce((sum, level, index) => sum + Math.min(qualifying[index], counts[level]), 0);
      options.push({ ...counts, predicted, cost: distance(counts, count, mix) / count + random() * 0.01 });
    }
  }
  return options;
}

export function selectMockQuestions(plan, pool, difficulty, {
  avoid = new Set(), prefer = new Set(), predictionSignals = new Map(), difficultyMix, random = Math.random,
} = {}) {
  const mix = difficultyMix ?? MOCK_DIFFICULTY_MIXES[difficulty];
  const tasks = plan.sections.flatMap(({ skill, tasks }) => tasks.map((task) => ({
    ...task, skill, pools: { easy: [], medium: [], hard: [] },
  })));
  const byTask = new Map(tasks.map((task) => [taskKey(task.skill, task.taskSlug), task]));
  const seen = new Set();
  for (const question of pool) {
    const task = byTask.get(taskKey(question.skill, question.taskSlug));
    if (!task || !Object.hasOwn(task.pools, question.difficulty) || seen.has(question.id)) continue;
    seen.add(question.id);
    task.pools[question.difficulty].push(question);
  }

  const shortages = tasks.flatMap(({ title, skill, count, pools }) => {
    const available = levels.reduce((sum, level) => sum + pools[level].length, 0);
    return available < count ? [{ title, skill, required: count, available }] : [];
  });
  if (shortages.length) return { shortages };

  // Keep the best allocation for each attainable test-wide total of Easy and Difficult.
  // Medium is determined by how many questions the processed tasks require.
  const stride = plan.questionCount + 1;
  let states = new Map([[0, { easy: 0, hard: 0, predicted: 0, cost: 0 }]]);
  for (const task of tasks) {
    const next = new Map();
    const options = taskOptions(task, mix, random, predictionSignals);
    for (const state of states.values()) {
      for (const option of options) {
        const easy = state.easy + option.easy;
        const hard = state.hard + option.hard;
        const key = easy * stride + hard;
        const predicted = state.predicted + option.predicted;
        const cost = state.cost + option.cost;
        const current = next.get(key);
        if (!current || predicted > current.predicted || (predicted === current.predicted && cost < current.cost)) {
          next.set(key, { easy, hard, predicted, cost, previous: state, option });
        }
      }
    }
    states = next;
  }

  let best;
  let bestPrimary = Infinity;
  let bestSecondary = Infinity;
  for (const state of states.values()) {
    const { easy, hard } = state;
    const counts = { easy, medium: plan.questionCount - easy - hard, hard };
    if (difficultyMix) {
      if (hard * 100 > plan.questionCount * MAX_AUTOMATIC_HARD_PERCENT ||
          levels.some((level) => mix[level] === 0 && counts[level] !== 0)) continue;
    } else if (!hasMockDifficultyMix(counts, difficulty)) continue;

    const deviation = distance(counts, plan.questionCount, mix);
    const primary = difficultyMix ? deviation : -state.predicted;
    const secondary = difficultyMix ? -state.predicted : deviation;
    if (primary < bestPrimary || (primary === bestPrimary &&
        (secondary < bestSecondary || (secondary === bestSecondary && state.cost < best.cost)))) {
      best = state;
      bestPrimary = primary;
      bestSecondary = secondary;
    }
  }
  if (!best) return { availableMix: countMockDifficulties([...byTask.values()].flatMap(({ pools }) => Object.values(pools).flat())) };

  const selections = [];
  const priority = ({ id }) => prefer.has(id) ? -1 : Number(avoid.has(id));
  for (const task of tasks.toReversed()) {
    const selected = levels.flatMap((level) => {
      const shuffled = shuffle(task.pools[level], random);
      return shuffled.sort((left, right) => (predictionSignals.get(right.id)?.weight ?? 0) - (predictionSignals.get(left.id)?.weight ?? 0) ||
        priority(left) - priority(right))
        .slice(0, best.option[level]);
    });
    selections.push(shuffle(selected, random));
    best = best.previous;
  }
  const questions = selections.reverse().flat();
  if (!difficultyMix) return { questions };
  const counts = countMockDifficulties(questions);
  const targetAdjusted = levels.some((level) => Math.abs(counts[level] - questions.length * mix[level] / 100) > 1);
  return { questions, targetAdjusted };
}

export function organizeMockQuestions(plan, questions) {
  let offset = 0;
  return plan.sections.map((section) => ({
    ...section,
    tasks: section.tasks.map((task) => {
      const selected = questions.slice(offset, offset + task.count);
      offset += task.count;
      if (selected.length !== task.count || selected.some((question) =>
        question?.skill !== section.skill || question?.taskSlug !== task.taskSlug)) {
        throw Object.assign(new Error('The selected questions no longer match the exam plan. Generate a new set.'), { statusCode: 409 });
      }
      return {
        ...task,
        questions: selected.map(({ id, questionCode, title, difficulty, isPrediction }) => ({
          id, questionCode, title, difficulty, isPrediction: Boolean(isPrediction),
        })),
      };
    }),
  }));
}
