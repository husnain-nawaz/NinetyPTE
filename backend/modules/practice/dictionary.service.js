const PROVIDER_TIMEOUT_MS = 6000;
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const CACHE_MAX_SIZE = 500;

const DATAMUSE_POS_LABELS = {
  n: 'noun',
  v: 'verb',
  adj: 'adjective',
  adv: 'adverb',
  u: 'term',
};

const dictionaryCache = new Map();

function buildSignal(clientSignal) {
  const timeoutSignal = AbortSignal.timeout(PROVIDER_TIMEOUT_MS);
  return clientSignal ? AbortSignal.any([clientSignal, timeoutSignal]) : timeoutSignal;
}

async function fetchProviderJson(url, clientSignal) {
  const response = await fetch(url, {
    headers: { Accept: 'application/json' },
    signal: buildSignal(clientSignal),
  });
  if (response.status === 404) return null;
  if (!response.ok) {
    const err = new Error(`Upstream HTTP ${response.status}`);
    err.isUpstreamError = true;
    throw err;
  }
  return response.json();
}

function setCachedEntry(cacheKey, value) {
  if (dictionaryCache.size >= CACHE_MAX_SIZE) {
    const oldestKey = dictionaryCache.keys().next().value;
    if (oldestKey !== undefined) dictionaryCache.delete(oldestKey);
  }
  dictionaryCache.set(cacheKey, {
    value,
    expiresAt: Date.now() + CACHE_TTL_MS,
  });
}

function getCachedEntry(cacheKey) {
  const hit = dictionaryCache.get(cacheKey);
  if (!hit) return null;
  if (Date.now() > hit.expiresAt) {
    dictionaryCache.delete(cacheKey);
    return null;
  }
  return hit.value;
}

export function cachedDictionaryPronunciation(word) {
  const entry = getCachedEntry(word);
  return { ipa: entry?.ipa || '', audioUrl: entry?.audioUrl || '' };
}

function providerAudio(value) {
  const url = typeof value === 'string' && value.startsWith('//') ? `https:${value}` : value;
  return typeof url === 'string' && /^https:\/\/(?:api\.dictionaryapi\.dev|upload\.wikimedia\.org)\//i.test(url)
    ? url : undefined;
}

/**
 * Provider 1: Free Dictionary API (dictionaryapi.dev — free, no key required).
 */
async function lookupFromDictionaryDev(word, signal) {
  const entries = await fetchProviderJson(
    `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`,
    signal
  );
  if (!Array.isArray(entries) || !entries.length) return null;

  const senses = entries.flatMap((entry) =>
    (entry.meanings || []).flatMap((meaning) => meaning.definitions || [])
  );
  const definitions = [...new Set(senses.map((sense) => sense.definition).filter(Boolean))];
  if (!definitions.length) return null;

  const phonetics = entries.flatMap((entry) => entry.phonetics || []);
  const ipa =
    entries.find((entry) => entry.phonetic)?.phonetic ||
    phonetics.find((p) => p.text)?.text ||
    '';

  return {
    word,
    ipa: ipa || undefined,
    audioUrl: phonetics.map((phonetic) => providerAudio(phonetic.audio)).find(Boolean),
    definitions,
    examples: [...new Set(senses.map((sense) => sense.example).filter(Boolean))],
    provider: 'dictionaryapi.dev',
  };
}

/**
 * Provider 2: Datamuse WordNet + IPA API (api.datamuse.com — free, no key required).
 */
async function lookupFromDatamuse(word, signal) {
  const entries = await fetchProviderJson(
    `https://api.datamuse.com/words?sp=${encodeURIComponent(word)}&qe=sp&md=dpr&ipa=1&max=1`,
    signal
  );
  const match = Array.isArray(entries) ? entries[0] : null;
  if (!match || !Array.isArray(match.defs) || !match.defs.length) return null;

  const definitions = [
    ...new Set(
      match.defs
        .map((raw) => {
          const line = String(raw || '');
          const tabIdx = line.indexOf('\t');
          if (tabIdx === -1) return line.trim();
          const pos = line.slice(0, tabIdx).trim();
          const text = line.slice(tabIdx + 1).trim();
          if (!text) return '';
          const posLabel = DATAMUSE_POS_LABELS[pos];
          return posLabel ? `(${posLabel}) ${text}` : text;
        })
        .filter(Boolean)
    ),
  ];
  if (!definitions.length) return null;

  const ipaTag = (match.tags || []).find(
    (tag) => typeof tag === 'string' && tag.startsWith('ipa_pron:')
  );
  const rawIpa = ipaTag ? ipaTag.slice('ipa_pron:'.length).trim() : '';

  return {
    word,
    ipa: rawIpa ? `/${rawIpa}/` : undefined,
    definitions,
    examples: [],
    provider: 'datamuse',
  };
}

/**
 * Provider 3: FreeDictionaryAPI v1 (Wiktionary mirror, server-side only — free, no key required).
 */
async function lookupFromFreeDictionaryV1(word, signal) {
  const payload = await fetchProviderJson(
    `https://freedictionaryapi.com/api/v1/entries/en/${encodeURIComponent(word)}`,
    signal
  );
  const allEntries = Array.isArray(payload?.entries) ? payload.entries : [];
  const englishEntries = allEntries.filter(
    (entry) => !entry?.language?.code || entry.language.code === 'en'
  );
  if (!englishEntries.length) return null;

  const definitions = [];
  const examples = [];

  for (const entry of englishEntries) {
    const senses = Array.isArray(entry.senses) ? entry.senses : [];
    for (const sense of senses) {
      if (sense?.definition) definitions.push(String(sense.definition).trim());
      if (Array.isArray(sense?.examples)) {
        for (const ex of sense.examples) {
          if (ex) examples.push(String(ex).trim());
        }
      }
      if (Array.isArray(sense?.subsenses)) {
        for (const sub of sense.subsenses) {
          if (sub?.definition) definitions.push(String(sub.definition).trim());
        }
      }
    }
  }

  const uniqueDefinitions = [...new Set(definitions.filter(Boolean))];
  if (!uniqueDefinitions.length) return null;

  const ipa =
    englishEntries
      .flatMap((entry) => entry.pronunciations || [])
      .find((pron) => pron?.text)?.text || '';

  return {
    word,
    ipa: ipa || undefined,
    definitions: uniqueDefinitions,
    examples: [...new Set(examples.filter(Boolean))],
    provider: 'freedictionaryapi.com',
  };
}

const PROVIDERS = [
  lookupFromDictionaryDev,
  lookupFromDatamuse,
  lookupFromFreeDictionaryV1,
];

/**
 * Resolves a word across free English dictionary APIs cleanly on the server.
 * Falls back automatically when the primary source does not contain the word.
 */
export async function lookupDictionaryEntry(rawWord, clientSignal) {
  const normalized = String(rawWord || '').trim().toLowerCase();
  if (!normalized) return null;

  const cached = getCachedEntry(normalized);
  if (cached) return cached;

  let sawUpstreamFailure = false;

  for (const queryProvider of PROVIDERS) {
    try {
      const entry = await queryProvider(normalized, clientSignal);
      if (entry) {
        setCachedEntry(normalized, entry);
        return entry;
      }
    } catch (error) {
      if (clientSignal?.aborted) throw error;
      sawUpstreamFailure = true;
    }
  }

  if (sawUpstreamFailure) {
    const err = new Error('Dictionary lookup unavailable.');
    err.statusCode = 503;
    throw err;
  }

  return null;
}
