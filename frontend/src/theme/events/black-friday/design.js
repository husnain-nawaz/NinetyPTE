import artwork from './artwork.webp?no-inline';
import scene from './scene.webp?no-inline';
import { createEventDesign } from '../eventDesign';

export default createEventDesign(artwork, scene, {
  scenePosition: '69% 50%',
  brand: { primary: '#263db2', hover: '#1c2e92', ink: '#121824', gradient: '#314bbc' },
  light: { canvas: '#f1f3fb', surface: '#fafbff', soft: '#e5eafd' },
  dark: {
    canvas: '#090c14', surface: '#13192a', elevated: '#1b2540', border: '#3a4975',
    text: '#f2f5ff', muted: '#abb8d7', primary: '#3d55c2', hover: '#3f57c6', accent: '#bcc9ff',
  },
  detail: '#bac8ff',
  radius: '12px',
  pattern: 'diagonal',
  artworkPosition: '63%',
});
