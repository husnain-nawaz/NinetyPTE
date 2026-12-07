import { useEffect, useMemo, useState } from 'react';
import { NotificationContext } from './notificationContext';
import SideToastContainer from './SideToastContainer';
import {
  notify,
  recordAdminActivity,
  subscribeAdminEvents,
  subscribeToasts,
} from './notificationStore';

/**
 * Provides global right-side 3-second action notifications and Super Admin activity log stream.
 */
export default function NotificationProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const [adminEvents, setAdminEvents] = useState([]);

  useEffect(() => {
    const unsubToasts = subscribeToasts(setToasts);
    const unsubAdmin = subscribeAdminEvents(setAdminEvents);
    return () => {
      unsubToasts();
      unsubAdmin();
    };
  }, []);

  const value = useMemo(
    () => ({
      toasts,
      adminEvents,
      notify,
      recordAdminActivity,
    }),
    [toasts, adminEvents]
  );

  return (
    <NotificationContext.Provider value={value}>
      {children}
      <SideToastContainer toasts={toasts} />
    </NotificationContext.Provider>
  );
}
