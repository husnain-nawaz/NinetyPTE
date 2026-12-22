import artwork from './artwork.webp?no-inline';
import scene from './scene.webp?no-inline';
import { createEventDesign } from '../eventDesign';

export default createEventDesign('event-christmas', artwork, scene, {
  scenePosition: '69% 45%',
  brand: { hover: '#1c502e', gradient: '#357850' },
  light: { canvas: '#f3f5ec', surface: '#fffdf7', soft: '#e7efdf' },
  dark: {
    canvas: '#0e1812', surface: '#18291f', elevated: '#23382a', border: '#3b5545',
    text: '#fff9ed', muted: '#c0d0be', primary: '#286d45', hover: '#20593a', accent: '#b8e0c1',
  },
  radius: '20px',
  pattern: 'stars',
  artworkPosition: '63%',
});
