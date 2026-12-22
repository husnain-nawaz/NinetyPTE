import artwork from './artwork.webp?no-inline';
import scene from './scene.webp?no-inline';
import { createEventDesign } from '../eventDesign';

export default createEventDesign(artwork, scene, {
  scenePosition: '63% 53%',
  brand: { primary: '#6d438a', hover: '#56336e', ink: '#281b3c', gradient: '#713c85' },
  light: { canvas: '#f6f0fa', surface: '#fffaff', soft: '#f0e4f7' },
  dark: {
    canvas: '#110e1a', surface: '#1e172b', elevated: '#2a203a', border: '#4a365b',
    text: '#fbf1ff', muted: '#cbb7d6', primary: '#7a4b90', hover: '#805094', accent: '#e3c4ff',
  },
  detail: '#f2ad71',
  radius: '12px',
  pattern: 'diagonal',
  artworkPosition: '66%',
});
