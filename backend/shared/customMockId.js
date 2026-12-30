const customMockIdPattern = /^(academic|core)-custom-(?:\d{13}|[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/;

export function isCustomMockId(id, track) {
  return typeof id === 'string' && ['academic', 'core'].includes(track) && customMockIdPattern.exec(id)?.[1] === track;
}
