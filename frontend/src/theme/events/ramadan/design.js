import artwork from './artwork.webp?no-inline';
import scene from './scene.webp?no-inline';
import { createEventDesign } from '../eventDesign';

export default createEventDesign(artwork, scene, {
  scenePosition: '62% 45%',
  brand: { primary: '#087456', hover: '#085d47', ink: '#0c342e', gradient: '#22725f' },
  light: { canvas: '#eef7f2', surface: '#fbfefa', soft: '#e0f2e8' },
  dark: {
    canvas: '#071714', surface: '#102821', elevated: '#17352c', border: '#2e5549',
    text: '#f1fbf5', muted: '#b0cbbf', primary: '#167659', hover: '#18785c', accent: '#9ae1c1',
  },
  detail: '#efcf8a',
  radius: '26px',
  pattern: 'lattice',
  artworkPosition: '68%',
});
