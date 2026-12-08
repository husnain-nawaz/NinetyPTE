import { normalizePassageDocument, passagePlainText } from '../modules/question-bank/questionPassage.js';

// Include the full length of a legacy highlighted prefix, space, and message.
export const ANNOUNCEMENT_MESSAGE_LIMIT = 60 + 1 + 260;

export function announcementMessageFields(document) {
  const messageDocument = normalizePassageDocument(document);
  if (!messageDocument) return null;

  const description = passagePlainText(messageDocument).trim();
  return {
    messageDocument,
    description,
    name: description.replace(/\s+/g, ' ').slice(0, 80).trimEnd(),
    headlineHighlight: '',
  };
}
