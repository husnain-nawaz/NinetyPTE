export const VOCAB_PAGE_SIZE = 50;

export const VOCAB_DECKS = [
  { id: 'my-list', title: 'My List', description: 'Words you save from practice or the Dictionary.' },
  { id: 'drag-drop', title: 'Reading Fill in the Blanks (Drag & Drop)', skill: 'reading', taskSlug: 'fill-in-the-blanks' },
  { id: 'dropdown', title: 'Reading Fill in the Blanks (Dropdown)', skill: 'reading', taskSlug: 'reading-writing-fill-in-the-blanks' },
  { id: 'dictation', title: 'Write From Dictation', skill: 'listening', taskSlug: 'write-from-dictation' },
  { id: 'listening-blanks', title: 'Listening Fill in the Blanks', skill: 'listening', taskSlug: 'fill-in-the-blanks' },
];

export function normalizeVocabWord(value) {
  if (typeof value !== 'string') return '';
  const word = value.trim().normalize('NFC').toLowerCase().replaceAll('’', "'");
  return word.length <= 80 && /^\p{L}+(?:['-]\p{L}+)*$/u.test(word) ? word : '';
}
