import { useEffect, useMemo, useRef, useState } from 'react';
import { fetchPracticeIndex, fetchPracticeQuestion, openPracticeQuestionUpdates } from './services/practiceApi';

function questionCacheKey({ track, skill, taskSlug }, reference) {
  return JSON.stringify([track, skill, taskSlug, reference]);
}

export default function usePracticeQuestionBank({ track, skill, taskSlug, requestedQuestionId, drawerOpen }) {
  const scope = useMemo(() => ({ track, skill, taskSlug }), [track, skill, taskSlug]);
  const [selection, setSelection] = useState(null);
  const [catalog, setCatalog] = useState(null);
  const [detail, setDetail] = useState(null);
  const [catalogRetry, setCatalogRetry] = useState(0);
  const [detailRetry, setDetailRetry] = useState(0);
  const [update, setUpdate] = useState(null);
  const catalogRef = useRef(null);
  const detailCache = useRef(new Map());
  const selectedReference = selection?.scope === scope ? selection.reference : null;
  const reference = selectedReference ?? requestedQuestionId;
  const liveRevision = update?.scope === scope ? update.revision : null;
  const currentDetail = detail?.scope === scope && detail.reference === reference && (detail.retry === detailRetry || detail.question) ? detail : null;
  const currentCatalog = catalog?.scope === scope && (catalog.retry === catalogRetry || !catalog.failed) ? catalog : null;
  const loadCatalog = drawerOpen || Boolean(currentDetail?.question);
  const loadDetail = !drawerOpen;
  const canConnect = Boolean(currentCatalog || currentDetail);

  useEffect(() => {
    if (!loadCatalog) return;
    const previous = catalogRef.current;
    if (previous?.scope === scope && previous.retry === catalogRetry && (!liveRevision || previous.revision === liveRevision)) return;
    const controller = new AbortController();
    fetchPracticeIndex({ ...scope, signal: controller.signal }).then(({ rows, revision }) => {
      if (controller.signal.aborted) return;
      const result = { rows, revision, scope, retry: catalogRetry, failed: false };
      catalogRef.current = result;
      setCatalog(result);
    }).catch(() => {
      if (!controller.signal.aborted) setCatalog((previous) => ({
        scope, retry: catalogRetry, rows: previous?.scope === scope ? previous.rows : [], failed: true,
      }));
    });
    return () => controller.abort();
  }, [scope, liveRevision, catalogRetry, loadCatalog]);

  useEffect(() => {
    if (!loadDetail) return;
    const key = questionCacheKey(scope, reference);
    const saved = detailCache.current.get(key);
    if (saved?.retry === detailRetry && (!liveRevision || liveRevision === saved.revision)) {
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
      const result = { question, revision, scope, reference, retry: detailRetry, failed: !question && selectedReference !== null };
      // Pin the first question so a live publication cannot change an answer in progress.
      const pinFirstQuestion = question && selectedReference === null;
      const resolved = pinFirstQuestion ? { ...result, reference: question.id } : result;
      const detailKey = pinFirstQuestion ? questionCacheKey(scope, question.id) : key;
      detailCache.current.set(detailKey, resolved);
      if (detailCache.current.size > 48) detailCache.current.delete(detailCache.current.keys().next().value);
      setDetail(resolved);
      if (pinFirstQuestion) setSelection({ scope, reference: question.id });
    }).catch(() => {
      if (!controller.signal.aborted) {
        setDetail((previous) => previous?.scope === scope && previous.reference === reference && previous.question
          ? previous : { scope, reference, retry: detailRetry, question: null, failed: true });
      }
    });
    return () => controller.abort();
  }, [scope, reference, selectedReference, liveRevision, detailRetry, loadDetail]);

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
          if (lastEventId) setUpdate((previous) => previous?.scope === scope && previous.revision === lastEventId
            ? previous : { scope, revision: lastEventId });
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
    catalogRevision: liveRevision ?? currentCatalog?.revision,
    question: currentDetail?.question ?? null,
    isCatalogLoading: !currentCatalog,
    isQuestionLoading: !currentDetail,
    catalogFailed: Boolean(currentCatalog?.failed),
    questionFailed: Boolean(currentDetail?.failed),
    selectQuestion: (id) => {
      const saved = detailCache.current.get(questionCacheKey(scope, id));
      if (saved?.scope === scope && saved.question && saved.retry === detailRetry && (!liveRevision || saved.revision === liveRevision)) {
        setDetail(saved);
      }
      setSelection({ scope, reference: id });
    },
    retryCatalog: () => setCatalogRetry((value) => value + 1),
    retryQuestion: () => setDetailRetry((value) => value + 1),
  };
}
