import artwork from './artwork.webp?no-inline';
import scene from './scene.webp?no-inline';
import { createEventDesign } from '../eventDesign';

export default createEventDesign(artwork, scene, {
  layout: 'rangoli',
  headline: "Light the way to your next PTE goal.",
  introduction: "Make this Diwali a fresh start. Build confidence across all four skills with practice tasks, scored mock tests, and feedback.",
  greeting: "Light up your practice.",
  leadSection: 'features',
  brand: { primary: '#9a2a61', hover: '#7a214d', ink: '#4e1941', gradient: '#953c70' },
  light: { canvas: '#fcf0f5', surface: '#fffafd', soft: '#f9e4ef' },
  dark: {
    canvas: '#1a0d1e', surface: '#2a1530', elevated: '#3a1e40', border: '#623a66',
    text: '#fff1fa', muted: '#d9b9d8', primary: '#a63477', hover: '#a93678', accent: '#ffc0e4',
  },
  detail: '#ffca71',
  radius: '26px',
  typography: 'serif',
  pattern: 'ornaments',
  artworkPosition: '66%',
});
