// Keep filtered-out entries in their existing slots when moving visible rows.
export function mergeOrderedSubset(order, orderedSubset) {
  const subset = new Set(orderedSubset);
  const currentSubset = order.filter((id) => subset.has(id));
  if (currentSubset.length !== orderedSubset.length || subset.size !== orderedSubset.length) return null;
  let index = 0;
  return order.map((id) => subset.has(id) ? orderedSubset[index++] : id);
}
