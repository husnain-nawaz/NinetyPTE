import artwork from './artwork.webp?no-inline';
import scene from './scene.webp?no-inline';
import { createEventDesign } from '../eventDesign';

export default createEventDesign('event-new-year', artwork, scene, {
  scenePosition: '58% 39%',
  brand: { hover: '#684411', gradient: '#9c7436' },
  light: { canvas: '#f9f6ed', surface: '#fffdf7', soft: '#f5edda' },
  dark: {
    canvas: '#101014', surface: '#19191f', elevated: '#26252b', border: '#473e31',
    text: '#fff9ee', muted: '#ccc2ad', primary: '#895a21', hover: '#78501c', accent: '#f2d691',
  },
  radius: '22px',
  pattern: 'stars',
  artworkPosition: '62%',
});
