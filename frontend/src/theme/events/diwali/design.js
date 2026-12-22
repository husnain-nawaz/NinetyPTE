import artwork from './artwork.webp?no-inline';
import scene from './scene.webp?no-inline';
import { createEventDesign } from '../eventDesign';

export default createEventDesign('event-diwali', artwork, scene, {
  scenePosition: '64% 57%',
  brand: { hover: '#842b25', gradient: '#b54d43' },
  light: { canvas: '#fff4e5', surface: '#fffbf2', soft: '#fde8c9' },
  dark: {
    canvas: '#1e100d', surface: '#2e1816', elevated: '#422522', border: '#69433c',
    text: '#fff2dc', muted: '#e4c1ab', primary: '#a43c32', hover: '#91352c', accent: '#ffd18a',
  },
  radius: '26px',
  pattern: 'ornaments',
  artworkPosition: '66%',
});
