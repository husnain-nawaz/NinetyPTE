export const FULL_MOCK_QUESTION_RANGE = { min: 60, max: 80 };

const parts = {
  speakingWriting: 'Speaking & Writing', reading: 'Reading', listening: 'Listening',
};

const questionSeconds = {
  speaking: {
    'read-aloud': 80, 'repeat-sentence': 30, 'describe-image': 70, 'retell-lecture': 145,
    'summarize-group-discussion': 275, 'respond-to-a-situation': 85, 'answer-short-question': 25,
  },
  reading: {
    'reading-writing-fill-in-the-blanks': 125, 'multiple-choice-multiple': 130,
    'reorder-paragraphs': 105, 'fill-in-the-blanks': 95, 'multiple-choice-single': 85,
  },
  listening: {
    'multiple-choice-multiple': 108, 'fill-in-the-blanks': 80, 'highlight-correct-summary': 110,
    'multiple-choice-single': 90, 'select-missing-word': 55, 'highlight-incorrect-words': 75, 'write-from-dictation': 55,
  },
};

export function isFullMockQuestionCount(count) {
  return Number.isInteger(count) && count >= FULL_MOCK_QUESTION_RANGE.min && count <= FULL_MOCK_QUESTION_RANGE.max;
}

export function fullMockPart(skill) {
  return skill === 'speaking' || skill === 'writing' ? 'speakingWriting' : skill;
}

export function orderFullMockQuestions(questions) {
  const order = Object.keys(parts);
  return questions.toSorted((a, b) => order.indexOf(fullMockPart(a.skill)) - order.indexOf(fullMockPart(b.skill)));
}

export function fixedMockTaskSeconds(track, taskSlug) {
  switch (taskSlug) {
    case 'summarize-written-text': return 600;
    case 'write-email': return 540;
    case 'write-essay': return 1200;
    case 'summarize-spoken-text': return track === 'core' ? 480 : 600;
    default: return 0;
  }
}

export function getMockTiming(track, mode, questions) {
  const grouped = new Map();
  const itemSeconds = questions.map(({ skill, taskSlug }, ordinal) => {
    const part = mode === 'full' ? fullMockPart(skill) : 'section';
    const fixed = fixedMockTaskSeconds(track, taskSlug);
    const estimate = fixed || questionSeconds[skill]?.[taskSlug] || 90;
    const group = grouped.get(part) ?? { id: part, label: parts[part], start: ordinal, seconds: 0 };
    group.end = ordinal + 1;
    group.seconds += estimate;
    grouped.set(part, group);
    return fixed;
  });
  const budgets = [...grouped.values()].map(({ seconds, ...part }) => ({ ...part, minutes: Math.ceil(seconds / 60) }));
  return { durationMinutes: budgets.reduce((sum, part) => sum + part.minutes, 0), parts: budgets, itemSeconds };
}

export function advanceMockTiming(timing, state, ordinal, at) {
  const ends = timing.parts.some(({ start }) => start === ordinal);
  return { ordinal, questionStartedAt: at, partStartedAt: ends ? at : state.partStartedAt };
}

export function mockTimingDeadlines(timing, state) {
  const part = timing.parts.find(({ end }) => state.ordinal < end);
  const limit = timing.itemSeconds[state.ordinal];
  const partDeadline = state.partStartedAt + part.minutes * 60_000;
  const questionDeadline = limit ? state.questionStartedAt + limit * 1000 : null;
  return { part, partDeadline, questionDeadline, deadline: Math.min(partDeadline, questionDeadline ?? Infinity) };
}

export function expireMockTiming(timing, state, now) {
  let current = state;
  while (current.ordinal < timing.itemSeconds.length) {
    const { part, partDeadline, deadline } = mockTimingDeadlines(timing, current);
    if (now < deadline) return { state: current };
    const next = deadline === partDeadline ? part.end : current.ordinal + 1;
    if (next === timing.itemSeconds.length) return { state: current, completedAt: deadline };
    current = advanceMockTiming(timing, current, next, deadline);
  }
  return { state: current };
}
