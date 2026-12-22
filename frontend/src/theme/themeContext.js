import { createContext, useContext } from 'react';
import {
  createDefaultSiteThemeConfig,
  DEFAULT_THEME,
} from './themePresets';

export const ThemeContext = createContext({
  siteThemeConfig: createDefaultSiteThemeConfig(),
  activeTheme: DEFAULT_THEME,
  effectiveTheme: DEFAULT_THEME,
  previewTheme: null,
  themeLoading: true,
  themeSaving: false,
  scheduleTime: 0,
  setPreviewTheme: () => {},
  saveWebsiteTheme: async () => {},
  refreshWebsiteTheme: async () => {},
});

/**
 * Access global website theme configuration, active palette, live preview, and DB save helper.
 */
export function useTheme() {
  return useContext(ThemeContext);
}
