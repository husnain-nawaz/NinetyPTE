import artwork from './artwork.webp?no-inline';
import scene from './scene.webp?no-inline';
import { createEventDesign } from '../eventDesign';

export default createEventDesign('event-eid', artwork, scene, {
  scenePosition: '65% 50%',
  brand: { hover: '#305337', gradient: '#58815b' },
  light: { canvas: '#f7f8ef', surface: '#fffdf6', soft: '#ebf1dc' },
  dark: {
    canvas: '#101912', surface: '#1a2a1e', elevated: '#25382a', border: '#405847',
    text: '#f9fbef', muted: '#c2d3c1', primary: '#3f6c49', hover: '#345d3d', accent: '#bfe3bb',
  },
  radius: '28px',
  pattern: 'arches',
  artworkPosition: '68%',
});
