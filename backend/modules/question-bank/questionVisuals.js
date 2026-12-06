export const DESCRIBE_IMAGE_CATEGORIES = Object.freeze([
  'Bar Chart',
  'Line Graph',
  'Pie Chart',
  'Table',
  'Process Diagram',
  'Map',
]);

const VIDEO_TYPES = new Map([
  ['retell-lecture', 'Video Lecture'],
  ['summarize-group-discussion', 'Video Discussion'],
]);

export function getOptionalQuestionMediaTypes(skill, taskSlug) {
  const video = skill === 'speaking' && VIDEO_TYPES.get(taskSlug);
  if (!video) return undefined;

  return { audio: 'Audio Only', image: 'Audio + Slide', video };
}
