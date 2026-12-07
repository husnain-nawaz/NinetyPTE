export const ANNOUNCEMENT_BAR_STYLES = {
  classic: 'Classic Blue',
  soft: 'Soft Notice',
  promotion: 'Promotion',
  important: 'Important',
};

export function normalizeAnnouncementBarStyle(value) {
  return typeof value === 'string' && Object.hasOwn(ANNOUNCEMENT_BAR_STYLES, value) ? value : 'classic';
}
