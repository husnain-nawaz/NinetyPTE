import { useCallback } from 'react';
import useStudentLiveData from '../../shared/analytics/useStudentLiveData';
import { mockExamRequest } from '../managedMockApi';

export function useMockScores(track) {
  const load = useCallback((signal) => mockExamRequest(`/runs/history?track=${track}`, { signal }), [track]);
  return useStudentLiveData(load);
}

export function useMockScoreReport(track, attemptId) {
  const match = /^(managed|saved)-(\d+)$/.exec(attemptId ?? '');
  const id = match?.[2];
  const kind = match?.[1];
  const load = useCallback(async (signal) => {
    const path = kind === 'managed' ? 'report' : 'saved-report';
    const report = await mockExamRequest(`/runs/${id}/${path}`, { signal });
    if (report.isCore !== (track === 'core')) throw Object.assign(new Error('Open this score from its exam track.'), { status: 404 });
    return report;
  }, [id, kind, track]);
  return useStudentLiveData(load, { enabled: Boolean(id), refreshMs: 0 });
}
