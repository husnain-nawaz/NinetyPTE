import Typesense from 'typesense';
import { env } from '../../config/env.js';

const COLLECTION = 'ninetypte_practice_questions_v1';
const FIELDS = [
  { name: 'scope', type: 'string', facet: true },
  { name: 'generation', type: 'string', facet: true },
  { name: 'indexedAt', type: 'int64' },
  { name: 'questionId', type: 'int64' },
  { name: 'title', type: 'string' },
  { name: 'promptText', type: 'string' },
  { name: 'transcriptText', type: 'string' },
];

export const hasTypesense = Boolean(env.typesenseUrl && env.typesenseApiKey);
let client;
let collectionReady;

async function getCollection() {
  if (!client) {
    const url = new URL(env.typesenseUrl);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
      throw new Error('Invalid Typesense endpoint');
    }
    client = new Typesense.Client({
      nodes: [{ url: url.href.replace(/\/$/, '') }],
      apiKey: env.typesenseApiKey,
      connectionTimeoutSeconds: 3,
      numRetries: 0,
      logLevel: 'silent',
    });
  }
  const collection = client.collections(COLLECTION);
  collectionReady ??= collection.retrieve().catch(async (error) => {
    if (error.httpStatus !== 404) throw error;
    try {
      await client.collections().create({ name: COLLECTION, fields: FIELDS });
    } catch (createError) {
      if (createError.httpStatus !== 409) throw createError;
    }
  }).catch((error) => {
    collectionReady = undefined;
    throw error;
  });
  await collectionReady;
  return collection;
}

export async function indexQuestionSnapshot(scope, generation, rows) {
  const indexedAt = Date.now();
  const documents = (await getCollection()).documents();
  for (let start = 0; start < rows.length; start += 100) {
    const batch = rows.slice(start, start + 100).map(({ id, title, promptText, transcriptText }) => ({
      id: `${scope}-${generation}-${id}`,
      questionId: Number(id),
      scope,
      generation,
      indexedAt,
      title,
      promptText,
      transcriptText,
    }));
    const jsonl = batch.map((document) => JSON.stringify(document)).join('\n');
    const response = await documents.import(jsonl, { action: 'upsert' }, { abortSignal: AbortSignal.timeout(5_000) });
    const imported = typeof response === 'string' ? response.trim().split('\n').map((line) => JSON.parse(line)) : [response];
    if (imported.length !== batch.length || imported.some((result) => !result.success)) {
      throw new Error('Typesense did not import the whole question batch');
    }
  }
  // Scope generations isolate concurrent rebuilds. Leave newer imports alone.
  await documents.delete({ filter_by: `scope:=${scope} && generation:!=${generation} && indexedAt:<${indexedAt}` });
}

export async function searchQuestionSnapshot(scope, generation, query, page, pageSize) {
  const collection = await getCollection();
  const result = await collection.documents().search({
    q: query,
    query_by: 'title,promptText,transcriptText',
    query_by_weights: '5,2,1',
    filter_by: `scope:=${scope} && generation:=${generation}`,
    num_typos: 2,
    prefix: true,
    drop_tokens_threshold: 0,
    enable_typos_for_numerical_tokens: false,
    sort_by: '_text_match:desc,questionId:desc',
    include_fields: 'questionId',
    page,
    per_page: pageSize,
  });
  return {
    hits: (result.hits || []).map(({ document, highlights }) => ({
      id: Number(document.questionId),
      tokens: highlights?.flatMap(({ matched_tokens }) => matched_tokens || []) || [],
    })),
    total: result.found,
  };
}
