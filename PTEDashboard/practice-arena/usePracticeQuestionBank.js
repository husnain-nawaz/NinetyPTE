import { useEffect, useMemo, useRef, useState } from 'react';
import { fetchPracticeIndex, fetchPracticeQuestion, openPracticeQuestionUpdates } from './services/practiceApi';

export default function usePracticeQuestionBank({ track, skill, taskSlug, requestedQuestionId }) {
  const scope = useMemo(() => ({ track, skill, taskSlug }), [track, skill, taskSlug]);
  const [selection, setSelection] = useState(null);
  const [catalog, setCatalog] = useState(null);
  const [detail, setDetail] = useState(null);
  const [retry, setRetry] = useState(0);
  const [liveRevision, setLiveRevision] = useState(null);
  const catalogRef = useRef(null);
  const detailCache = useRef(new Map());
  const selectedReference = selection?.scope === scope ? selection.reference : null;
  const reference = selectedReference ?? requestedQuestionId;
  const currentDetail = detail?.scope === scope && detail.reference === reference && (detail.retry === retry || detail.question) ? detail : null;
  const currentCatalog = catalog?.scope === scope ? catalog : null;
  const canConnect = detail?.scope === scope && catalog?.scope === scope;

  useEffect(() => {
    const previous = catalogRef.current;
    if (previous?.scope === scope && previous.retry === retry && (!liveRevision || previous.revision === liveRevision)) return;
    const controller = new AbortController();
    fetchPracticeIndex({ ...scope, signal: controller.signal }).then(({ rows, revision }) => {
      if (controller.signal.aborted) return;
      const result = { rows, revision, scope, retry, failed: false };
      catalogRef.current = result;
      setCatalog(result);
    }).catch(() => {
      if (!controller.signal.aborted) setCatalog((previous) => ({ scope, rows: previous?.scope === scope ? previous.rows : [], failed: true }));
    });
    return () => controller.abort();
  }, [scope, liveRevision, retry]);

  useEffect(() => {
    const key = JSON.stringify([scope.track, scope.skill, scope.taskSlug, reference]);
    const saved = detailCache.current.get(key);
    if (saved?.retry === retry && (!liveRevision || liveRevision === saved.revision)) {
      setDetail(saved);
      return;
    }
    const controller = new AbortController();
    const params = { ...scope, signal: controller.signal };
    async function load() {
      const result = await fetchPracticeQuestion(params, reference);
      return !result.question && reference && selectedReference === null ? fetchPracticeQuestion(params) : result;
    }
    load().then(({ question, revision }) => {
      if (controller.signal.aborted) return;
      const result = { question, revision, scope, reference, retry, failed: !question && selectedReference !== null };
      // Pin the first question so a live publication cannot change an answer in progress.
      const pinFirstQuestion = question && selectedReference === null;
      const resolved = pinFirstQuestion ? { ...result, reference: question.id } : result;
      const detailKey = pinFirstQuestion ? JSON.stringify([scope.track, scope.skill, scope.taskSlug, question.id]) : key;
      detailCache.current.set(detailKey, resolved);
      if (detailCache.current.size > 48) detailCache.current.delete(detailCache.current.keys().next().value);
      setDetail(resolved);
      if (pinFirstQuestion) setSelection({ scope, reference: question.id });
    }).catch(() => {
      if (!controller.signal.aborted) setDetail({ scope, reference, retry, question: null, failed: true });
    });
    return () => controller.abort();
  }, [scope, reference, selectedReference, liveRevision, retry]);

  useEffect(() => {
    if (!canConnect) return;
    let updates;
    function syncVisibility() {
      if (document.hidden) {
        updates?.close();
        updates = null;
      } else if (!updates) {
        updates = openPracticeQuestionUpdates(scope);
        updates?.addEventListener('message', ({ lastEventId }) => {
          if (lastEventId) setLiveRevision(lastEventId);
        });
      }
    }
    syncVisibility();
    document.addEventListener('visibilitychange', syncVisibility);
    return () => {
      updates?.close();
      document.removeEventListener('visibilitychange', syncVisibility);
    };
  }, [scope, canConnect]);

  return {
    rows: currentCatalog?.rows,
    question: currentDetail?.question ?? null,
    isCatalogLoading: !currentCatalog,
    isQuestionLoading: !currentDetail,
    catalogFailed: Boolean(currentCatalog?.failed),
    questionFailed: Boolean(currentDetail?.failed),
    selectQuestion: (id) => setSelection({ scope, reference: id }),
    retryQuestions: () => setRetry((value) => value + 1),
  };
}
