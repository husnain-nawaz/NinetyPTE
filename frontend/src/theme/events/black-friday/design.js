import artwork from './artwork.webp?no-inline';
import scene from './scene.webp?no-inline';
import { createEventDesign } from '../eventDesign';

export default createEventDesign('event-black-friday', artwork, scene, {
  scenePosition: '69% 50%',
  brand: { hover: '#961c23', gradient: '#363234' },
  light: { canvas: '#f4f4f4', surface: '#fdfdfd', soft: '#f9e5e6' },
  dark: {
    canvas: '#111111', surface: '#1a1a1b', elevated: '#252526', border: '#424246',
    text: '#f7f7f7', muted: '#c7c7c8', primary: '#b6262f', hover: '#9c2027', accent: '#ffadb1',
  },
  radius: '12px',
  pattern: 'diagonal',
  artworkPosition: '63%',
});
