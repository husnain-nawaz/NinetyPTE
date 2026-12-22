export const EVENT_THEME_PRESETS = [
  {
    id: 'event-new-year',
    name: 'New Year',
    description: 'Midnight blue, gold fireworks and a polished celebration look.',
    swatches: ['#102040', '#244788', '#f2cf80'],
  },
  {
    id: 'event-lunar-new-year',
    name: 'Lunar New Year',
    description: 'Lacquer red, gold details and illuminated paper lanterns.',
    swatches: ['#411521', '#a32b31', '#f5cf7d'],
  },
  {
    id: 'event-ramadan',
    name: 'Ramadan',
    description: 'Emerald nights, crescent lanterns and geometric detailing.',
    swatches: ['#0c342e', '#087456', '#efcf8a'],
  },
  {
    id: 'event-eid',
    name: 'Eid',
    description: 'Ivory arches, teal accents and warm festive lighting.',
    swatches: ['#153d40', '#0e6971', '#f6dda8'],
  },
  {
    id: 'event-diwali',
    name: 'Diwali',
    description: 'Magenta and amber with oil lamps and rich floral patterns.',
    swatches: ['#4e1941', '#9a2a61', '#ffca71'],
  },
  {
    id: 'event-halloween',
    name: 'Halloween',
    description: 'Nightfall plum, glowing pumpkins and crisp copper accents.',
    swatches: ['#281b3c', '#6d438a', '#f2ad71'],
  },
  {
    id: 'event-christmas',
    name: 'Christmas',
    description: 'Evergreen, cranberry and gold with softly lit pine branches.',
    swatches: ['#153b2d', '#1e6b4e', '#f1d297'],
  },
  {
    id: 'event-black-friday',
    name: 'Black Friday',
    description: 'Graphite, bold cobalt and sharp metallic highlights.',
    swatches: ['#121824', '#263db2', '#bac8ff'],
  },
].map((preset) => ({ ...preset, isEventPreset: true }));
