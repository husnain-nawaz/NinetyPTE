import { dashboardImageUrl, dashboardVideoSource } from './dashboardContent.js';

export const SIDEBAR_BANNERS_KEY = 'student_sidebar_banners';
export const ACTIVE_SIDEBAR_BANNER_LIMIT = 10;
export const SIDEBAR_BANNER_LIBRARY_LIMIT = 100;
export const SIDEBAR_BANNER_TRACKS = ['both', 'academic', 'core'];

export function sidebarBannerMediaUrl(type, value) {
  if (typeof value !== 'string') return '';
  const url = value.trim();
  if (type === 'video') return dashboardVideoSource(url)?.url ?? '';
  return type === 'image' || type === 'promotion' ? dashboardImageUrl(url) : '';
}

export function sidebarBannerDestination(value) {
  if (typeof value !== 'string' || value.length > 1024) return '';
  const url = value.trim();
  if (url.startsWith('/')) return url.startsWith('//') || /[\\\s]/.test(url) ? '' : url;
  return /^https:\/\//i.test(url) ? dashboardImageUrl(url) : '';
}
