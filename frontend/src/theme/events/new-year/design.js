import artwork from './artwork.webp?no-inline';
import scene from './scene.webp?no-inline';
import { createEventDesign } from '../eventDesign';

export default createEventDesign(artwork, scene, {
  layout: 'horizon',
  headline: "A new year. A stronger PTE score.",
  introduction: "Turn your next goal into a study plan with PTE Academic and Core practice, scored mock tests, and feedback after every attempt.",
  greeting: "Start the year with a plan.",
  leadSection: 'features',
  brand: { primary: '#244788', hover: '#1a346a', ink: '#102040', gradient: '#2b5295' },
  light: { canvas: '#f3f6fc', surface: '#fcfdff', soft: '#e9effc' },
  dark: {
    canvas: '#090f1f', surface: '#111b30', elevated: '#1b2842', border: '#32486d',
    text: '#f3f6ff', muted: '#a8b8d5', primary: '#335cb1', hover: '#365eb6', accent: '#b7ccff',
  },
  detail: '#f2cf80',
  radius: '22px',
  typography: 'modern',
  pattern: 'stars',
  artworkPosition: '62%',
});
