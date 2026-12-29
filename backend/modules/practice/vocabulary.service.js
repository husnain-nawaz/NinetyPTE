import { getDataSource } from '../../config/database.js';
import { ensureTables, readWithSchemaRecovery } from '../../database/schema.js';
import { normalizeVocabWord, VOCAB_DECKS, VOCAB_PAGE_SIZE } from '../../shared/vocabDecks.js';
import { readDragDropQuestion } from '../question-bank/dragDropBlanks.js';
import { readDropdownQuestion } from '../question-bank/dropdownBlanks.js';
import { listPracticeVocabularySources } from '../question-bank/questionBank.model.js';
import { getQuestionBankRevision } from '../question-bank/questionBankUpdates.js';
import { readTypedBlanksQuestion } from '../question-bank/typedBlanks.js';
import { readWriteFromDictationQuestion } from '../question-bank/writeFromDictation.js';
import { cachedDictionaryPronunciation } from './dictionary.service.js';

const table = 'practice_vocab_words';
const corpusCache = new Map();
const stopWords = new Set(`
  about after again against also among another around because been before being both could does doing
  down during each either even every from further have having here into just like made make many
  might more most much must near need next none only onto other ours over same shall should since
  some still such than that them then there these they thing things this those through thus together
  under until upon used very want well were what whatever when where whether which while whom whose
  will with within without would your yours yourself themselves itself our ours theirs wasn't weren't
  aren't hasn't haven't didn't don't doesn't couldn't wouldn't shouldn't won't
`.trim().split(/\s+/));

function wordsIn(text, minLength) {
  const words = String(text ?? '').match(/\p{L}+(?:['’\-]\p{L}+)*/gu) || [];
  return new Set(words.map(normalizeVocabWord).filter(word => word.length >= minLength && !stopWords.has(word)));
}

function questionTexts(deck, question) {
  const { promptText, transcriptText, modelAnswer } = question;
  if (deck.id === 'dictation') return [readWriteFromDictationQuestion(question).sentence, []];
  if (deck.id === 'drag-drop') {
    const { text, answers } = readDragDropQuestion(promptText, modelAnswer);
    return [text, answers];
  }
  if (deck.id === 'dropdown') {
    const { text, blanks } = readDropdownQuestion(promptText, modelAnswer);
    return [text, blanks.map(blank => blank?.answer)];
  }
  const { text, answers } = readTypedBlanksQuestion(promptText, modelAnswer);
  return [transcriptText || text, answers];
}

function rankVocabulary(deck, questions) {
  const frequency = new Map();
  for (const question of questions) {
    const [text, answers] = questionTexts(deck, question);
    const answerWords = wordsIn(answers.join(' '), 2);
    for (const word of new Set([...wordsIn(text, 4), ...answerWords])) {
      if (!frequency.has(word)) frequency.set(word, { word, questionCount: 0, answerCount: 0 });
      const term = frequency.get(word);
      term.questionCount++;
      if (answerWords.has(word)) term.answerCount++;
    }
  }
  return [...frequency.values()]
    .filter(term => term.questionCount >= 2 || term.answerCount || deck.id === 'dictation')
    .sort((a, b) => b.questionCount - a.questionCount || b.answerCount - a.answerCount || a.word.localeCompare(b.word, 'en'));
}

async function readCorpus(track, deck) {
  const scope = { track, skill: deck.skill, taskSlug: deck.taskSlug };
  const revision = await getQuestionBankRevision(scope).catch(() => null);
  const key = `${track}/${deck.id}`;
  const cached = corpusCache.get(key);
  if (revision !== null && cached?.revision === revision && cached.until > Date.now()) return cached.result;

  const result = listPracticeVocabularySources(scope).then(rows => rankVocabulary(deck, rows));
  if (revision === null) return result;
  corpusCache.set(key, { revision, result, until: Date.now() + 60_000 });
  return result.catch(error => {
    if (corpusCache.get(key)?.result === result) corpusCache.delete(key);
    throw error;
  });
}

let schema;
function ensureVocabTable() {
  schema ??= ensureTables('practice', [table]).catch(error => {
    schema = undefined;
    throw error;
  });
  return schema;
}

async function query(sql, params) {
  const source = await getDataSource('practice');
  return readWithSchemaRecovery(() => source.query(sql, params), ensureVocabTable);
}

function vocabWord(word, row) {
  const pronunciation = cachedDictionaryPronunciation(word);
  return {
    word,
    known: Boolean(row?.is_known),
    saved: Boolean(row?.saved_at),
    note: row?.note || '',
    ipa: pronunciation.ipa || row?.ipa || '',
    audioUrl: pronunciation.audioUrl,
  };
}

const userWords = `SELECT word, is_known, saved_at, note, ipa FROM ${table} WHERE user_id = ? AND learning_reset_id = 0`;

export async function readVocabWord(userId, word) {
  const [row] = await query(`${userWords} AND word = ?`, [userId, word]);
  return vocabWord(word, row);
}

export async function updateVocabWord(userId, word, { known, saved, note }) {
  const ipa = cachedDictionaryPronunciation(word).ipa.slice(0, 160) || null;
  await query(`INSERT INTO ${table} (user_id, word, is_known, saved_at, note, ipa)
    VALUES (?, ?, ?, IF(?, UTC_TIMESTAMP(), NULL), ?, ?)
    ON DUPLICATE KEY UPDATE
      is_known = COALESCE(?, is_known),
      saved_at = CASE WHEN ? IS NULL THEN saved_at WHEN ? THEN COALESCE(saved_at, UTC_TIMESTAMP()) ELSE NULL END,
      note = CASE WHEN ? = 0 THEN NULL ELSE COALESCE(?, note) END,
      ipa = COALESCE(?, ipa), updated_at = CURRENT_TIMESTAMP`,
  [userId, word, known ? 1 : 0, saved === true, note || null, ipa,
    known ?? null, saved ?? null, saved ?? null, saved ?? null, note ?? null, ipa]);
  return readVocabWord(userId, word);
}

export async function readVocabulary(userId, track, { deckId, search = '', status = 'all', page = 1, exportAll = false } = {}) {
  const decks = deckId ? VOCAB_DECKS.filter(deck => deck.id === deckId) : VOCAB_DECKS;
  const [rows, ...corpora] = await Promise.all([
    query(`${userWords} ORDER BY saved_at DESC, id DESC`, [userId]),
    ...decks.map(deck => deck.skill ? readCorpus(track, deck) : null),
  ]);
  const byWord = new Map(rows.map(row => [row.word, row]));
  const collections = decks.map((deck, index) => {
    const terms = corpora[index] ?? rows.filter(row => row.saved_at).map(({ word }) => ({ word }));
    const known = terms.filter(({ word }) => byWord.get(word)?.is_known).length;
    return { id: deck.id, terms, known, total: terms.length };
  });
  if (!deckId) return { decks: collections.map(({ terms, ...summary }) => summary) };

  const { terms, ...summary } = collections[0];
  const matches = terms.filter(({ word }) => {
    const known = Boolean(byWord.get(word)?.is_known);
    return word.includes(search) && (status === 'all' || (status === 'known') === known);
  });
  const pages = Math.max(1, Math.ceil(matches.length / VOCAB_PAGE_SIZE));
  const current = Math.min(page, pages);
  const visible = exportAll ? matches : matches.slice((current - 1) * VOCAB_PAGE_SIZE, current * VOCAB_PAGE_SIZE);
  const items = visible.map(({ word, questionCount }) => ({ ...vocabWord(word, byWord.get(word)), questionCount }));
  return { ...summary, items, matches: matches.length, page: current, pages };
}
