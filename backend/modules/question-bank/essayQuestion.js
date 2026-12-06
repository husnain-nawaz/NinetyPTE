export function isWriteEssayTask(skill, taskSlug) {
  return skill === 'writing' && taskSlug === 'write-essay';
}

export function getEssayQuestionText(question) {
  return question.promptText?.trim() || question.title?.trim() || '';
}
