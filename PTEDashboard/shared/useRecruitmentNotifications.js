import { useCallback, useEffect, useState } from 'react';
import { jobRequest } from '../../frontend/src/jobs/jobApplicationApi';
import { notify } from '../../frontend/src/notifications';

const endpoint = '/api/notifications/job-applications';
const dateFormat = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long' });

export default function useRecruitmentNotifications(userId) {
  const [inbox, setInbox] = useState(null);
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => setRevision((count) => count + 1), []);

  useEffect(() => {
    if (userId == null) return;
    const request = new AbortController();
    jobRequest(endpoint, { signal: request.signal, cache: 'no-store' }).then((items) => {
      if (!request.signal.aborted && Array.isArray(items)) setInbox({ userId, items });
    }).catch(() => {});
    return () => request.abort();
  }, [userId, revision]);

  async function update(action, id) {
    try {
      await jobRequest(endpoint, { method: 'PATCH', body: JSON.stringify({ action, id }), headers: { 'Content-Type': 'application/json' } });
      setInbox((previous) => {
        if (!previous || previous.userId !== userId) return previous;
        const matches = (item) => id === undefined || item.id === id;
        const items = action === 'dismiss' ? previous.items.filter((item) => !matches(item))
          : previous.items.map((item) => matches(item) ? { ...item, unread: false } : item);
        return { userId, items };
      });
      refresh();
      return true;
    } catch (error) {
      notify.error(error.message || 'Could not update notifications.');
      return false;
    }
  }

  const notifications = inbox && inbox.userId === userId ? inbox.items.map((item) => ({
    ...item, id: `job-update-${item.id}`, recruitmentId: item.id,
    avatarInitials: 'NP', kind: 'system', date: dateFormat.format(new Date(item.createdAt)),
  })) : [];
  return { notifications, refresh, update };
}
