import { createContext, useContext } from 'react';
import { notify, recordAdminActivity } from './notificationStore';

export const NotificationContext = createContext({
  toasts: [],
  adminEvents: [],
  notify,
  recordAdminActivity,
});

export function useNotify() {
  return useContext(NotificationContext);
}
