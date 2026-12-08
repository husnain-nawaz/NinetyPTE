export function puckEditorSearch(path) {
  return `?${new URLSearchParams({ view: 'puck-editor', page: path })}`;
}
