import { Router } from 'express';
import { asyncHandler, sendError, sendSuccess } from '../../shared/apiResponse.js';
import { requireAuth } from '../auth/auth.middleware.js';
import { lookupDictionaryEntry } from './dictionary.service.js';
import {
  createCommunityAnswer,
  ensurePracticeTables,
  listCommunityAnswers,
  listPracticeAttempts,
  savePracticeAttempt,
} from './practice.model.js';

const practiceRouter = Router();

const neuralVoices = new Map([
  ['female-in', 'en-IN-NeerjaNeural'],
  ['male-au', 'en-AU-WilliamNeural'],
  ['male-us', 'en-US-GuyNeural'],
  ['female-uk', 'en-GB-SoniaNeural'],
]);

practiceRouter.get('/pronunciation/voices', (_req, res) => {
  const available = process.env.AZURE_SPEECH_KEY && /^[a-z0-9]+$/.test(process.env.AZURE_SPEECH_REGION || '');
  res.json({ voices: available ? [...neuralVoices.keys()] : [] });
});

practiceRouter.post('/pronunciation', requireAuth, asyncHandler(async (req, res) => {
  const { text, voice } = req.body || {};
  const name = neuralVoices.get(voice);
  if (!name || typeof text !== 'string' || !text.trim() || text.length > 5000) {
    return sendError(res, 'Invalid pronunciation request.', 400);
  }
  const region = process.env.AZURE_SPEECH_REGION;
  const key = process.env.AZURE_SPEECH_KEY;
  if (!key || !region || !/^[a-z0-9]+$/.test(region)) {
    return sendError(res, 'Neural speech is not configured.', 503);
  }
  const escaped = text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  const response = await fetch(`https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`, {
    method: 'POST',
    headers: {
      'Ocp-Apim-Subscription-Key': key,
      'Content-Type': 'application/ssml+xml',
      'X-Microsoft-OutputFormat': 'audio-24khz-48kbitrate-mono-mp3',
      'User-Agent': 'NinetyPTE',
    },
    body: `<speak version="1.0" xml:lang="${name.slice(0, 5)}"><voice name="${name}">${escaped}</voice></speak>`,
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) return sendError(res, 'Speech service unavailable.', 502);
  res.type('audio/mpeg').send(Buffer.from(await response.arrayBuffer()));
}));

practiceRouter.get(
  '/attempts',
  requireAuth,
  asyncHandler(async (req, res) => {
    await ensurePracticeTables();
    const attempts = await listPracticeAttempts(req.user.id, req.query.skill);
    return sendSuccess(res, attempts, 'Loaded practice attempts');
  })
);

practiceRouter.post(
  '/attempts',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { skill, taskSlug, questionCode } = req.body || {};
    if (!skill || !taskSlug || !questionCode) {
      return sendError(res, 'skill, taskSlug, and questionCode are required.', 400);
    }
    await ensurePracticeTables();
    const saved = await savePracticeAttempt(req.user.id, req.body);
    return sendSuccess(res, saved, 'Saved practice attempt', 201);
  })
);

practiceRouter.get(
  '/community/:questionCode',
  asyncHandler(async (req, res) => {
    await ensurePracticeTables();
    const posts = await listCommunityAnswers(req.params.questionCode);
    return sendSuccess(res, posts, 'Loaded community answers');
  })
);

practiceRouter.post(
  '/community/:questionCode',
  requireAuth,
  asyncHandler(async (req, res) => {
    const answerText = String(req.body?.answerText || '').trim();
    if (!answerText) {
      return sendError(res, 'answerText is required.', 400);
    }
    await ensurePracticeTables();
    const created = await createCommunityAnswer(req.user, req.params.questionCode, answerText);
    return sendSuccess(res, created, 'Posted community answer', 201);
  })
);

practiceRouter.get(
  '/dictionary',
  asyncHandler(async (req, res) => {
    const cleaned = String(req.query.word || '')
      .trim()
      .replace(/^[^a-zA-Z'-]+|[^a-zA-Z'-]+$/g, '')
      .slice(0, 80);
    if (!cleaned) {
      return sendError(res, 'word query parameter is required.', 400);
    }

    const controller = new AbortController();
    req.on('close', () => {
      if (!res.writableEnded) controller.abort();
    });

    const entry = await lookupDictionaryEntry(cleaned, controller.signal);
    if (!entry) {
      return sendError(res, 'No dictionary entry found.', 404);
    }

    return sendSuccess(res, entry, 'Loaded dictionary entry');
  })
);

export default practiceRouter;
