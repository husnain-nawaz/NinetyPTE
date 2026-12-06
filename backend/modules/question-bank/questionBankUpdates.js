import { createHash, randomUUID } from 'node:crypto';
import { watch } from 'node:fs';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { env } from '../../config/env.js';
import { MEDIA_STORAGE_ROOT } from '../media/voiceStorage.service.js';

const banks = [env.databases.qAcad, env.databases.qCore].map(({ host, port, database }) => [host, port, database]);
const directory = path.join(MEDIA_STORAGE_ROOT, 'question-bank-updates', hash(banks));
const streamsByFile = new Map();
let watcher;
let heartbeat;

function hash(value) {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex');
}

function revisionFile({ track, skill, taskSlug }) {
  return `${hash([track, skill, taskSlug])}.revision`;
}

async function readRevision(file) {
  try {
    return await readFile(path.join(directory, file), 'utf8');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return '0';
  }
}

export function getQuestionBankRevision(scope) {
  return readRevision(revisionFile(scope));
}

async function sendRevision(file) {
  const streams = streamsByFile.get(file);
  if (!streams) return;
  const revision = await readRevision(file);
  for (const [res, previous] of streams) {
    if (res.writableEnded || res.destroyed || revision === previous) continue;
    streams.set(res, revision);
    if (!res.write(`id: ${revision}\ndata: ${JSON.stringify(revision)}\n\n`)) res.end();
  }
}

function stopWatching() {
  watcher?.close();
  watcher = undefined;
  clearInterval(heartbeat);
}

export function closeQuestionBankUpdateStreams() {
  stopWatching();
  for (const streams of streamsByFile.values()) {
    for (const res of streams.keys()) res.end();
  }
  streamsByFile.clear();
}

export async function streamQuestionBankUpdates(scope, res) {
  await mkdir(directory, { recursive: true, mode: 0o700 });
  if (res.destroyed || res.writableEnded) return;

  if (!watcher) {
    watcher = watch(directory, { persistent: false }, (_event, file) => {
      if (file && streamsByFile.has(file)) sendRevision(file).catch(closeQuestionBankUpdateStreams);
    });
    watcher.on('error', closeQuestionBankUpdateStreams);
    heartbeat = setInterval(() => {
      for (const streams of streamsByFile.values()) {
        for (const res of streams.keys()) {
          if (!res.writableEnded && !res.destroyed && !res.write(': keepalive\n\n')) res.end();
        }
      }
    }, 25000);
    heartbeat.unref();
  }

  const file = revisionFile(scope);
  const streams = streamsByFile.get(file) || new Map();
  streams.set(res, undefined);
  streamsByFile.set(file, streams);
  res.on('close', () => {
    streams.delete(res);
    if (streamsByFile.get(file) === streams && streams.size === 0) streamsByFile.delete(file);
    if (streamsByFile.size === 0) stopWatching();
  });

  res.set({
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-store, no-transform',
    'X-Accel-Buffering': 'no',
  });
  res.flushHeaders();
  res.write('retry: 10000\n\n');
  await sendRevision(file).catch(() => res.end());
}

export async function publishQuestionBankUpdates(scopes) {
  if (!scopes.length) return;
  try {
    await mkdir(directory, { recursive: true, mode: 0o700 });
    const revision = randomUUID();
    for (const file of new Set(scopes.map(revisionFile))) {
      const target = path.join(directory, file);
      const temp = `${target}.${revision}.tmp`;
      try {
        await writeFile(temp, revision, { flag: 'wx', mode: 0o600 });
        await rename(temp, target);
      } finally {
        await rm(temp, { force: true });
      }
    }
  } catch (error) {
    console.error('[NinetyPTE] Could not publish a question bank update:', error.message);
  }
}
