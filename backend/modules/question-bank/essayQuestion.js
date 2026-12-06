export function isWriteEssayTask(skill, taskSlug) {
  return skill === 'writing' && taskSlug === 'write-essay';
}

export function getEssayQuestionText(question) {
  return question.promptText?.trim() || question.title?.trim() || '';
}

export function getEssayTitleFromQuestion(questionText) {
  return Array.from(questionText.trim().replace(/\s+/g, ' ')).slice(0, 255).join('').trimEnd();
}

export function getEssayDisplayTitle(title, questionText) {
  const label = title?.trim() || '';
  return label === getEssayTitleFromQuestion(questionText) ? '' : label;
}
