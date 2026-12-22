const designModules = import.meta.glob('./events/*/design.js', { import: 'default' });
const designs = new Map();

export function loadEventThemeDesign(id) {
  if (!designs.has(id)) {
    const load = designModules[`./events/${id.slice('event-'.length)}/design.js`];
    if (!load) return Promise.reject(new Error('This event design is unavailable.'));
    designs.set(id, load().catch((error) => {
      designs.delete(id);
      throw error;
    }));
  }
  return designs.get(id);
}
