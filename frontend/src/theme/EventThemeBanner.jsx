import { useTheme } from './themeContext';

export default function EventThemeBanner({ compact = false }) {
  const { effectiveTheme } = useTheme();
  if (!effectiveTheme.eventDesign) return null;

  return (
    <div className={compact ? 'event-theme-banner event-theme-banner--compact' : 'event-theme-banner'}>
      <div className="event-theme-banner__frame">
        <span className="event-theme-banner__title">{effectiveTheme.name}</span>
      </div>
    </div>
  );
}
