import artwork from './artwork.webp?no-inline';
import scene from './scene.webp?no-inline';
import { createEventDesign } from '../eventDesign';

export default createEventDesign(artwork, scene, {
  layout: 'lantern',
  headline: "A fresh start for your PTE journey.",
  introduction: "Build momentum this Lunar New Year with guided PTE practice for Academic and Core, plus mock tests when you’re ready.",
  greeting: "Make your next step count.",
  leadSection: 'products',
  brand: { primary: '#a32b31', hover: '#82252c', ink: '#411521', gradient: '#9d3438' },
  light: { canvas: '#fff4ed', surface: '#fffbf7', soft: '#ffede3' },
  dark: {
    canvas: '#190d13', surface: '#29141d', elevated: '#3b1c29', border: '#654051',
    text: '#fff4e9', muted: '#dab6be', primary: '#ac353d', hover: '#b23840', accent: '#ffbac0',
  },
  detail: '#f5cf7d',
  radius: '16px',
  typography: 'serif',
  pattern: 'lattice',
  artworkPosition: '66%',
});
