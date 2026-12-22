import artwork from './artwork.webp?no-inline';
import scene from './scene.webp?no-inline';
import { createEventDesign } from '../eventDesign';

export default createEventDesign(artwork, scene, {
  scenePosition: '69% 45%',
  brand: { primary: '#1e6b4e', hover: '#18563f', ink: '#153b2d', gradient: '#5b2d46' },
  light: { canvas: '#f3f6ee', surface: '#fffdf9', soft: '#e7f1e8' },
  dark: {
    canvas: '#0d1713', surface: '#16271e', elevated: '#1d362a', border: '#335443',
    text: '#f7fbf1', muted: '#b9cdbf', primary: '#2d6f4f', hover: '#307352', accent: '#a8e0c1',
  },
  detail: '#f1d297',
  radius: '20px',
  pattern: 'stars',
  artworkPosition: '63%',
});
