import './eventExperience.css';
import { EVENT_THEME_PRESETS } from '../../../../backend/shared/eventThemePresets.js';

const patterns = {
  stars: 'radial-gradient(circle at 5px 5px, var(--event-thread) 1px, transparent 1.7px) 0 0 / 19px 19px',
  lattice: 'repeating-conic-gradient(from 45deg, var(--event-thread) 0 1deg, transparent 1deg 89deg, var(--event-thread) 89deg 90deg) 0 0 / 30px 30px',
  arches: 'radial-gradient(ellipse at 50% 100%, transparent 65%, var(--event-thread) 67% 70%, transparent 73%) 0 0 / 26px 15px',
  ornaments: 'radial-gradient(circle, transparent 26%, var(--event-thread) 27% 30%, transparent 31%) 0 0 / 28px 28px',
  diagonal: 'repeating-linear-gradient(135deg, transparent 0 11px, var(--event-thread) 11px 12px, transparent 12px 22px)',
};

export function createEventDesign(id, artwork, scene, {
  brand, light, dark, radius, pattern, artworkPosition, scenePosition,
}) {
  const { swatches: [ink, primary, detail, accent = detail] } = EVENT_THEME_PRESETS.find((preset) => preset.id === id);

  return {
    tokens: {
      primary,
      primaryHover: brand.hover,
      secondary: ink,
      accentSoft: light.soft,
      navbarFrom: ink,
      navbarVia: primary,
      navbarTo: brand.gradient,
      lightBg: light.canvas,
      lightSurface: light.surface,
      darkCanvas: dark.canvas,
      darkSurface: dark.surface,
      darkElevated: dark.elevated,
      darkBorder: dark.border,
      darkText: dark.text,
      darkMutedText: dark.muted,
      darkAccent: dark.accent,
    },
    darkBrand: { primary: dark.primary, primaryHover: dark.hover },
    styles: {
      '--event-artwork': `url("${artwork}")`,
      '--event-scene': `url("${scene}")`,
      '--event-artwork-position': artworkPosition,
      '--event-scene-position': scenePosition,
      '--event-ink': ink,
      '--event-detail': detail,
      '--event-accent': accent,
      '--event-radius': radius,
      '--event-pattern': patterns[pattern],
    },
  };
}
