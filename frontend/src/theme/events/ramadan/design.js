import artwork from './artwork.webp?no-inline';
import scene from './scene.webp?no-inline';
import { createEventDesign } from '../eventDesign';

export default createEventDesign('event-ramadan', artwork, scene, {
  scenePosition: '62% 45%',
  brand: { hover: '#104b37', gradient: '#237953' },
  light: { canvas: '#eff5eb', surface: '#fbfdf7', soft: '#e5efd9' },
  dark: {
    canvas: '#081710', surface: '#11251c', elevated: '#193429', border: '#345544',
    text: '#f8faea', muted: '#b8cebe', primary: '#1c6f4e', hover: '#165c42', accent: '#a7e0bc',
  },
  radius: '26px',
  pattern: 'lattice',
  artworkPosition: '68%',
});
