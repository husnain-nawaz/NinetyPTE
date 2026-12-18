export const DROPDOWN_TASK = 'reading-writing-fill-in-the-blanks';

export function passageBlankIds(text) {
  return Array.from(String(text || '').matchAll(/\[\[([1-9]\d*)\]\]/g), match => match[1]);
}

export function countFormattedBlankMarkers(node) {
  if (node.type === 'text') return passageBlankIds(node.text).length;
  return (node.content || []).reduce((sum, child) => sum + countFormattedBlankMarkers(child), 0);
}

// Read answer-only questions from the original editor without changing stored records.
export function readDropdownQuestion(text = '', model = {}) {
  if (Array.isArray(model?.dropdownBlanks)) return { text, blanks: model.dropdownBlanks };
  const answers = Array.isArray(model?.answers) ? model.answers : [];
  let rest = text;
  let marked = '';
  const blanks = answers.map((raw, index) => {
    const answer = String(raw || '').trim();
    const id = String(index + 1);
    const marker = `[[${id}]]`;
    const escaped = answer.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const explicit = rest.match(new RegExp(`\\[\\[${id}\\]\\]|\\[${escaped}\\]|_{2,}`, 'i'));
    const match = explicit || (answer && rest.match(new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, 'iu')));
    if (match) {
      marked += rest.slice(0, match.index) + marker;
      rest = rest.slice(match.index + match[0].length);
    } else {
      marked += rest + ' ' + marker;
      rest = '';
    }
    const options = ['restrict', 'observe', 'decline'].filter(word => word !== answer);
    options.splice(index % (options.length + 1), 0, answer);
    return { id, options, answer };
  });
  return { text: marked + rest, blanks };
}

export function dropdownQuestionError(text, blanks) {
  const ids = passageBlankIds(text);
  if (!ids.length) return 'Insert at least one blank in the passage.';
  const passage = text.replace(/\[\[[1-9]\d*\]\]/g, '');
  if (!passage.trim()) return 'Enter the passage around the blanks.';
  if (/\[\[|\]\]/.test(passage)) return 'Use the Blank control to add each dropdown.';
  if (new Set(ids).size !== ids.length) return 'Each blank can appear only once in the passage.';
  if (!Array.isArray(blanks) || blanks.length !== ids.length) return 'Provide choices for every blank in the passage.';
  for (const [index, id] of ids.entries()) {
    const blank = blanks[index];
    if (blank?.id !== id) return 'The blanks must match their markers in passage order.';
    const options = blank.options;
    if (!Array.isArray(options) || options.length < 2 || options.some(option => typeof option !== 'string' || !option.trim())) {
      return `Enter at least two choices for blank ${id}.`;
    }
    if (new Set(options.map(option => option.trim().toLowerCase())).size !== options.length) {
      return `Use different choices for blank ${id}.`;
    }
    if (!options.includes(blank.answer)) return `Select the correct answer for blank ${id}.`;
  }
  return '';
}
