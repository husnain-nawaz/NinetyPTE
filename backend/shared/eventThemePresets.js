export const EVENT_THEME_PRESETS = [
  {
    id: 'event-new-year',
    name: 'New Year',
    description: 'Midnight black with champagne gold and silver fireworks.',
    swatches: ['#18181e', '#805619', '#f2cf72', '#d4d8df'],
  },
  {
    id: 'event-lunar-new-year',
    name: 'Lunar New Year',
    description: 'Lantern red and warm gold, inspired by Chinese New Year decorations.',
    swatches: ['#380c10', '#a42120', '#f7ca61'],
  },
  {
    id: 'event-ramadan',
    name: 'Ramadan',
    description: 'Deep emerald and brass gold, inspired by Ramadan lanterns at night.',
    swatches: ['#09271f', '#155f46', '#eac579'],
  },
  {
    id: 'event-eid',
    name: 'Eid',
    description: 'Soft ivory, leafy green and warm gold for an Eid celebration.',
    swatches: ['#20392a', '#416746', '#f8e7be', '#deeddb'],
  },
  {
    id: 'event-diwali',
    name: 'Diwali',
    description: 'Marigold orange, vermilion and rangoli pink.',
    swatches: ['#421d1b', '#a1382e', '#ffbf49', '#df6b94'],
  },
  {
    id: 'event-halloween',
    name: 'Halloween',
    description: 'Pumpkin orange and near-black charcoal.',
    swatches: ['#191513', '#9c420f', '#ffa13d'],
  },
  {
    id: 'event-christmas',
    name: 'Christmas',
    description: 'Evergreen pine, holly red and warm gold.',
    swatches: ['#142f20', '#24613a', '#efd294', '#df5961'],
  },
  {
    id: 'event-black-friday',
    name: 'Black Friday',
    description: 'Retail sale red, graphite black and clean white.',
    swatches: ['#171717', '#b4252c', '#f7f7f6', '#ec444d'],
  },
].map((preset) => ({ ...preset, isEventPreset: true }));
