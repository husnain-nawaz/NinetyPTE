import { useCallback, useEffect, useState } from 'react';
import { jobRequest } from '../../frontend/src/jobs/jobApplicationApi';
import pollJobData from '../../frontend/src/jobs/pollJobData';
import { notify } from '../../frontend/src/notifications';

const dateFormat = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long' });

export default function useStudentNotificationInbox(userId, category) {
  const endpoint = `/api/notifications/${category}`;
  const [inbox, setInbox] = useState(null);
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => setRevision((count) => count + 1), []);

  useEffect(() => {
    if (userId == null) return;
    const finishWithoutItems = () => setInbox((previous) => previous?.userId === userId ? previous : { userId, items: [] });
    return pollJobData((signal) => jobRequest(endpoint, { signal, cache: 'no-store' }), (items) => {
      if (Array.isArray(items)) setInbox({ userId, items });
      else finishWithoutItems();
    }, { refreshMs: 30_000, onError: finishWithoutItems });
  }, [endpoint, userId, revision]);

  useEffect(() => {
    if (userId == null) return;
    function refreshWhenVisible() {
      if (!document.hidden) refresh();
    }
    document.addEventListener('visibilitychange', refreshWhenVisible);
    return () => document.removeEventListener('visibilitychange', refreshWhenVisible);
  }, [userId, refresh]);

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
    ...item, id: `${category}-${item.id}`, inboxId: item.id,
    avatarInitials: 'NP', kind: 'system', date: dateFormat.format(new Date(item.createdAt)),
  })) : [];
  return { notifications, pending: userId != null && inbox?.userId !== userId, refresh, update };
}
