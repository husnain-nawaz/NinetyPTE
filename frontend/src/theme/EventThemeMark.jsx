import { useTheme } from './themeContext';

export default function EventThemeMark() {
  const { effectiveTheme } = useTheme();
  if (!effectiveTheme.eventDesign) return null;
  return <span className="event-brand-mark">{effectiveTheme.name}</span>;
}
