import artwork from './artwork.webp?no-inline';
import scene from './scene.webp?no-inline';
import { createEventDesign } from '../eventDesign';

export default createEventDesign('event-halloween', artwork, scene, {
  scenePosition: '63% 53%',
  brand: { hover: '#7c350d', gradient: '#bd5b19' },
  light: { canvas: '#fbf1e5', surface: '#fffaf2', soft: '#f8e6d0' },
  dark: {
    canvas: '#151211', surface: '#231a15', elevated: '#30231b', border: '#4e392b',
    text: '#fff4e7', muted: '#d3bbab', primary: '#a64a16', hover: '#903d12', accent: '#ffbd74',
  },
  radius: '12px',
  pattern: 'diagonal',
  artworkPosition: '66%',
});
