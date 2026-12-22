import { useTheme } from './themeContext';

export default function EventThemeSurface({ surface, ...props }) {
  const { effectiveTheme } = useTheme();
  const Surface = effectiveTheme.eventDesign?.[surface];
  return Surface ? <Surface theme={effectiveTheme} {...props} /> : null;
}

export function EventPublicPageFrame({ enabled, children }) {
  if (!enabled) return children;

  return (
    <div data-event-content-layout className="contents">
      <EventThemeSurface surface="Interior" />
      <div data-event-route-view className="contents">{children}</div>
    </div>
  );
}
