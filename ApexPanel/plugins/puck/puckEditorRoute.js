export const PUCK_BASE_PREVIEW_PARAM = 'puck-base-preview';

export function puckEditorSearch(path) {
  return `?${new URLSearchParams({ view: 'puck-editor', page: path })}`;
}
