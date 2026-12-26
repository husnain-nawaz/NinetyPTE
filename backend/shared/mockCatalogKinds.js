export const MOCK_CATALOG_KINDS = { preset: 'Preset MT', prediction: 'Prediction MT' };

export function matchesMockCatalogKind(kind, filters) {
  return (!filters.prediction && !filters.preset) || Boolean(filters[kind]);
}
