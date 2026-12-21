export const QUESTION_EXPORT_MODES = {
  references: 'references',
  full: 'full',
};

export function questionArchiveName({ track, skill, taskSlug, linked }) {
  const suffix = linked === QUESTION_EXPORT_MODES.references ? '-references' : '';
  return `${track}-${skill}-${taskSlug}-questions${suffix}.zip`;
}
