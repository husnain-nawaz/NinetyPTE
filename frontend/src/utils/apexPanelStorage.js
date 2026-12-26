export const APEX_PANEL_STORAGE = {
  activity: 'ninetypte:apexpanel-activity-v1',
  notificationsReadAt: 'ninetypte:apexpanel-notifications-read-at',
  hiddenNotifications: 'ninetypte:apexpanel-hidden-notifications-v1',
  sidebarCollapsed: 'ninetypte:apexpanel-sidebar-collapsed',
  sidebarPins: 'ninetypte:apexpanel-sidebar-pins-v1',
};

if (typeof window !== 'undefined') {
  const migrations = [
    ['ninetypte_superadmin_activity_v1', APEX_PANEL_STORAGE.activity],
    ['ninetypte_superadmin_notif_read_at', APEX_PANEL_STORAGE.notificationsReadAt],
    ['ninetypte_superadmin_notif_hidden_v1', APEX_PANEL_STORAGE.hiddenNotifications],
    ['ninetypte:superadmin-sidebar-collapsed', APEX_PANEL_STORAGE.sidebarCollapsed],
  ];
  for (const [previousKey, key] of migrations) {
    try {
      const storage = window.localStorage;
      const previousValue = storage.getItem(previousKey);
      if (previousValue === null) continue;
      if (storage.getItem(key) === null) storage.setItem(key, previousValue);
      storage.removeItem(previousKey);
    } catch {
      // Keep the previous value if browser storage is unavailable or full.
    }
  }
}
