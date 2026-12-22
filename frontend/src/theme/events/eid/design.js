import artwork from './artwork.webp?no-inline';
import scene from './scene.webp?no-inline';
import { createEventDesign } from '../eventDesign';

export default createEventDesign(artwork, scene, {
  layout: 'arch',
  headline: "Celebrate how far you’ve come.",
  introduction: "Eid Mubarak. When you’re ready for the next milestone, keep preparing for PTE Academic and Core at your own pace.",
  greeting: "Eid Mubarak. Your next milestone awaits.",
  leadSection: 'stories',
  brand: { primary: '#0e6971', hover: '#0e525a', ink: '#153d40', gradient: '#317983' },
  light: { canvas: '#f5f7ef', surface: '#fffdf6', soft: '#e6efe6' },
  dark: {
    canvas: '#0b1819', surface: '#12272a', elevated: '#1c3739', border: '#315357',
    text: '#f8f7ec', muted: '#b3cdcb', primary: '#12727b', hover: '#16767e', accent: '#a9e0df',
  },
  detail: '#f6dda8',
  radius: '28px',
  typography: 'serif',
  pattern: 'arches',
  artworkPosition: '68%',
});
