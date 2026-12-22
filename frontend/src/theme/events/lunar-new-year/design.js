import artwork from './artwork.webp?no-inline';
import scene from './scene.webp?no-inline';
import { createEventDesign } from '../eventDesign';

export default createEventDesign('event-lunar-new-year', artwork, scene, {
  scenePosition: '64% 46%',
  brand: { hover: '#851818', gradient: '#b52b24' },
  light: { canvas: '#fff4e8', surface: '#fffcf4', soft: '#f9e5d3' },
  dark: {
    canvas: '#1b0d10', surface: '#2c1317', elevated: '#3c1b20', border: '#693238',
    text: '#fff4e0', muted: '#dcbeb1', primary: '#aa2826', hover: '#982321', accent: '#ffc083',
  },
  radius: '16px',
  pattern: 'lattice',
  artworkPosition: '66%',
});
