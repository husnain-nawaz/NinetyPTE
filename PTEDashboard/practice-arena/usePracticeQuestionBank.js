import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { fetchPracticeQuestion, openPracticeQuestionUpdates } from './services/practiceApi';

function questionCacheKey({ track, skill, taskSlug }, reference, position) {
  return JSON.stringify([track, skill, taskSlug, reference, position]);
}

export default function usePracticeQuestionBank({ track, skill, taskSlug, requestedQuestionId, drawerOpen }) {
  const scope = useMemo(() => ({ track, skill, taskSlug }), [track, skill, taskSlug]);
  const [selection, setSelection] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailRetry, setDetailRetry] = useState(0);
  const [update, setUpdate] = useState(null);
  const [firstPageRead, setFirstPageRead] = useState(null);
  const detailCache = useRef(new Map());
  const selected = selection?.scope === scope ? selection : null;
  const reference = selected ? selected.reference : requestedQuestionId;
  const position = selected?.position;
  const liveRevision = update?.scope === scope ? update.revision : firstPageRead?.revision ?? detail?.revision ?? null;
  const key = questionCacheKey(scope, reference, position);
  const currentDetail = detail?.key === key && (detail.retry === detailRetry || detail.question) ? detail : null;
  const canConnect = Boolean(firstPageRead || detail);
  const markPageLoaded = useCallback((revision) => setFirstPageRead((previous) => previous ?? { revision }), []);

  useEffect(() => {
    if (drawerOpen) return;
    const saved = detailCache.current.get(key);
    if (saved?.retry === detailRetry && (!liveRevision || liveRevision === saved.revision)) {
      setDetail(saved);
      return;
    }
    const controller = new AbortController();
    const params = { ...scope, signal: controller.signal };
    async function load() {
      const result = await fetchPracticeQuestion(params, reference, { position, navigation: true });
      return !result.question && reference && !selected ? fetchPracticeQuestion(params, '', { navigation: true }) : result;
    }
    load().then(({ question, revision, position: questionPosition, total }) => {
      if (controller.signal.aborted) return;
      // Pin the resolved question so a live publication cannot change an answer in progress.
      const pinQuestion = question && (!selected || position !== undefined);
      const detailKey = pinQuestion ? questionCacheKey(scope, question.id) : key;
      const result = { key: detailKey, question, revision, position: questionPosition, total, retry: detailRetry, failed: !question && Boolean(selected) };
      if (question) detailCache.current.set(detailKey, result);
      if (detailCache.current.size > 48) detailCache.current.delete(detailCache.current.keys().next().value);
      setDetail(result);
      if (pinQuestion) setSelection({ scope, reference: question.id });
    }).catch(() => {
      if (!controller.signal.aborted) {
        setDetail((previous) => previous?.key === key && previous.question
          ? previous : { key, retry: detailRetry, question: null, failed: true });
      }
    });
    return () => controller.abort();
  }, [scope, key, reference, position, selected, liveRevision, detailRetry, drawerOpen]);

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
    catalogRevision: liveRevision,
    question: currentDetail?.question ?? null,
    position: currentDetail?.position ?? 0,
    total: currentDetail?.total ?? 0,
    isQuestionLoading: !currentDetail,
    questionFailed: Boolean(currentDetail?.failed),
    markPageLoaded,
    selectQuestion: (id) => {
      const saved = detailCache.current.get(questionCacheKey(scope, id));
      if (saved?.retry === detailRetry && (!liveRevision || saved.revision === liveRevision)) {
        setDetail(saved);
      }
      setSelection({ scope, reference: id });
    },
    selectPosition: (position) => setSelection({ scope, reference: '', position }),
    retryQuestion: () => setDetailRetry((value) => value + 1),
  };
}
