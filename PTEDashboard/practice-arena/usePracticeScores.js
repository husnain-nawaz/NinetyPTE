import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { fetchPracticeAttempts, fetchPracticeCounts } from './services/aiScoringApi';

export default function usePracticeScores({ track, skill, taskSlug, questionId, drawerOpen }) {
  const scope = useMemo(() => ({ track, skill, taskSlug }), [track, skill, taskSlug]);
  const [scoresByQuestion, setScoresByQuestion] = useState({});
  const [counts, setCounts] = useState(null);
  const [loaded, setLoaded] = useState({});
  const [failedQuestion, setFailedQuestion] = useState(null);
  const [retry, setRetry] = useState(0);
  const resetRef = useRef(false);
  const countsLoaded = counts !== null;
  const attemptsLoaded = Boolean(questionId && Object.hasOwn(loaded, questionId));

  useEffect(() => {
    if (!drawerOpen || countsLoaded || resetRef.current) return;
    const controller = new AbortController();
    fetchPracticeCounts({ ...scope, signal: controller.signal }).then((result) => {
      if (!controller.signal.aborted && !resetRef.current) setCounts(result);
    }).catch(() => {
      // Counts are supplementary. A later visit can retry without blocking the question list.
    });
    return () => controller.abort();
  }, [scope, countsLoaded, drawerOpen]);

  useEffect(() => {
    if (drawerOpen || !questionId || attemptsLoaded || resetRef.current) return;
    const controller = new AbortController();
    fetchPracticeAttempts({ ...scope, questionId, signal: controller.signal }).then((attempts) => {
      if (controller.signal.aborted || resetRef.current) return;
      setScoresByQuestion((previous) => {
        const current = Object.hasOwn(previous, questionId) ? previous[questionId] : [];
        const existing = new Set(current.map(({ id }) => id));
        return { ...previous, [questionId]: [...current, ...attempts.filter(({ id }) => !existing.has(id))] };
      });
      setLoaded((previous) => ({ ...previous, [questionId]: true }));
      setFailedQuestion((previous) => previous === questionId ? null : previous);
    }).catch(() => {
      if (!controller.signal.aborted && !resetRef.current) setFailedQuestion(questionId);
    });
    return () => controller.abort();
  }, [scope, drawerOpen, questionId, attemptsLoaded, retry]);

  const practicedCount = useCallback((id) => {
    const localCount = Object.hasOwn(scoresByQuestion, id) ? scoresByQuestion[id].length : 0;
    const storedCount = counts && Object.hasOwn(counts, id) ? counts[id] : 0;
    return Object.hasOwn(loaded, id) ? localCount : Math.max(localCount, storedCount);
  }, [scoresByQuestion, counts, loaded]);

  return {
    setScoresByQuestion,
    practicedCount,
    currentScores: Object.hasOwn(scoresByQuestion, questionId) ? scoresByQuestion[questionId] : [],
    isLoading: Boolean(questionId && !drawerOpen && !attemptsLoaded && !resetRef.current && failedQuestion !== questionId),
    failed: Boolean(questionId && failedQuestion === questionId && !resetRef.current),
    retryScores: () => {
      setFailedQuestion(null);
      setRetry((value) => value + 1);
    },
    resetScores: () => {
      resetRef.current = true;
      setCounts({});
      setScoresByQuestion({});
    },
  };
}
