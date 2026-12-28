export { mergeOrderedSubset as mergeMockCatalogOrder } from './mergeOrderedSubset.js';

const position = (item) => Number(item.displayOrder ?? item.display_order) || Number.MAX_SAFE_INTEGER;

export function compareMockCatalogPosition(left, right) {
  return position(left) - position(right);
}

export function sameMockCatalogOrder(left, right) {
  return left.length === right.length && left.every((code, index) => code === right[index]);
}
