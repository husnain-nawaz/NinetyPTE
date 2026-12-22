import { useEffect } from 'react';
import { useStoredAuthUser } from '../hooks/useStoredAuthUser';
import { isSuperAdmin } from '../utils/auth';
import { EVENT_THEME_PRESETS } from './themePresets';
import { useTheme } from './themeContext';

export const EVENT_THEME_PREVIEW_PARAM = 'event-theme-preview';

export default function EventThemeRoutePreview({ presetId }) {
  const user = useStoredAuthUser();
  const { setPreviewTheme } = useTheme();
  const preset = isSuperAdmin(user) && EVENT_THEME_PRESETS.find(({ id }) => id === presetId);

  useEffect(() => {
    if (!preset) return;
    setPreviewTheme(preset);
    return () => setPreviewTheme((current) => current === preset ? null : current);
  }, [preset, setPreviewTheme]);

  return null;
}
