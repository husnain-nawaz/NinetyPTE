const position = (item) => Number(item.displayOrder ?? item.display_order) || Number.MAX_SAFE_INTEGER;

export function compareMockCatalogPosition(left, right) {
  return position(left) - position(right);
}

// Keep filtered-out entries in their existing slots when moving visible rows.
export function mergeMockCatalogOrder(currentCodes, orderedSubset) {
  const subset = new Set(orderedSubset);
  const currentSubset = currentCodes.filter((code) => subset.has(code));
  if (currentSubset.length !== orderedSubset.length || subset.size !== orderedSubset.length) return null;
  let index = 0;
  return currentCodes.map((code) => subset.has(code) ? orderedSubset[index++] : code);
}

export function sameMockCatalogOrder(left, right) {
  return left.length === right.length && left.every((code, index) => code === right[index]);
}
