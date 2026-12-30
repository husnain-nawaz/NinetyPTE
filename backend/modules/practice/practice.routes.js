import { Router } from 'express';
import { asyncHandler, sendError, sendSuccess } from '../../shared/apiResponse.js';
import { communityPageInput } from '../../shared/communityPages.js';
import { normalizeVocabWord, VOCAB_DECKS } from '../../shared/vocabDecks.js';
import { requireStudentPortal } from '../auth/auth.middleware.js';
import { requireLiveLearning } from '../learning-data/learningDataAccess.js';
import { saveLearningChange } from '../learning-data/learningDataReset.js';
import { practiceSubmissionHandler, savePracticeSubmission } from './practiceSubmissionQuota.js';
import { lookupDictionaryEntry } from './dictionary.service.js';
import { readVocabulary, readVocabWord, updateVocabWord } from './vocabulary.service.js';
import { getPrivateAiConfig } from '../ai-evaluation/aiEvaluation.model.js';
import { translateSentences } from '../ai-evaluation/providers/gemini.provider.js';
import { getLatestVoicePitchResult, saveVoicePitchResult } from './voicePitch.model.js';
import { registerCommunityReplyRoutes } from './communityReplies.routes.js';
import {
  listAvailableNeuralVoiceIds,
  NEURAL_VOICE_MAP,
  streamNeuralSpeechToResponse,
  synthesizeNeuralSpeech,
} from './pronunciation.service.js';
import {
  createCommunityAnswer,
  deleteCommunityAnswer,
  ensurePracticeTables,
  isVisibleForumPost,
  listCommunityAnswers,
  listPracticeAttempts,
  savePracticeAttempt,
} from './practice.model.js';

const practiceRouter = Router();

practiceRouter.get('/voice-pitch/results/latest', requireStudentPortal, requireLiveLearning, asyncHandler(async (req, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  return sendSuccess(res, await getLatestVoicePitchResult(req.user.id));
}));

practiceRouter.post('/voice-pitch/results', requireStudentPortal, requireLiveLearning, asyncHandler(async (req, res) => {
  const result = await saveLearningChange(req.user.id, req.learningStartedAt, () => saveVoicePitchResult(req.user.id, req.body));
  return sendSuccess(res, result, 'Voice pitch result saved.', 201);
}));

const translationLanguages = new Set('Arabic Bangla Dutch Filipino French German Gujarati Hindi Indonesian Italian Japanese Korean Malay Malayalam Mandarin Marathi Nepali Persian Portuguese Punjabi Sinhalese Spanish Tamil Telugu Thai Turkish Urdu Vietnamese'.split(' '));
practiceRouter.post('/translate', requireStudentPortal, asyncHandler(async (req, res) => {
  const { sentences, language } = req.body || {};
  if (!translationLanguages.has(language) || !Array.isArray(sentences) || !sentences.length ||
      !sentences.every(line => typeof line === 'string' && line.trim()) || sentences.join(' ').length > 20000) {
    return sendError(res, 'Invalid translation request.', 400);
  }
  const config = await getPrivateAiConfig();
  try {
    const translations = await translateSentences(sentences, language, config?.geminiApiKey || undefined);
    return sendSuccess(res, { translations }, 'Question translated');
  } catch {
    return sendError(res, 'Translation is temporarily unavailable. Please try again.', 503);
  }
}));

practiceRouter.get('/pronunciation/voices', requireStudentPortal, (_req, res) => {
  res.json({ voices: listAvailableNeuralVoiceIds() });
});

practiceRouter.get('/pronunciation', requireStudentPortal, asyncHandler(async (req, res) => {
  const voice = String(req.query.voice || '').trim();
  const text = String(req.query.text || '').trim();
  if (!NEURAL_VOICE_MAP.has(voice) || !text || text.length > 2500) {
    return sendError(res, 'Invalid pronunciation request.', 400);
  }

  const controller = new AbortController();
  res.on('close', () => {
    if (!res.writableEnded) controller.abort();
  });

  try {
    const streamed = await streamNeuralSpeechToResponse(text, voice, res, controller.signal);
    if (!streamed && !res.headersSent) {
      return sendError(res, 'Speech service unavailable.', 503);
    }
  } catch {
    if (!res.headersSent) {
      return sendError(res, 'Speech service unavailable.', 503);
    }
    if (!res.writableEnded) res.end();
  }
}));

practiceRouter.post('/pronunciation/warm', requireStudentPortal, asyncHandler(async (req, res) => {
  const { text, voice } = req.body || {};
  if (!NEURAL_VOICE_MAP.has(voice) || typeof text !== 'string' || !text.trim() || text.length > 2500) {
    return sendError(res, 'Invalid pronunciation request.', 400);
  }
  await synthesizeNeuralSpeech(text, voice).catch(() => null);
  return sendSuccess(res, { cached: true }, 'Warmed pronunciation cache');
}));

practiceRouter.post('/pronunciation', requireStudentPortal, asyncHandler(async (req, res) => {
  const { text, voice } = req.body || {};
  if (!NEURAL_VOICE_MAP.has(voice) || typeof text !== 'string' || !text.trim() || text.length > 2500) {
    return sendError(res, 'Invalid pronunciation request.', 400);
  }

  const controller = new AbortController();
  res.on('close', () => {
    if (!res.writableEnded) controller.abort();
  });

  const audioBuffer = await synthesizeNeuralSpeech(text, voice, controller.signal).catch(() => null);
  if (!audioBuffer || audioBuffer.length === 0) {
    return sendError(res, 'Speech service unavailable.', 503);
  }

  res.type('audio/mpeg').send(audioBuffer);
}));

practiceRouter.get(
  '/attempts',
  requireStudentPortal,
  requireLiveLearning,
  asyncHandler(async (req, res) => {
    await ensurePracticeTables();
    const attempts = await listPracticeAttempts(req.user.id, req.query.skill);
    return sendSuccess(res, attempts, 'Loaded practice attempts');
  })
);

practiceRouter.post(
  '/attempts',
  requireStudentPortal,
  requireLiveLearning,
  practiceSubmissionHandler(async (req, res) => {
    const { skill, taskSlug, questionCode } = req.body || {};
    if (!skill || !taskSlug || !questionCode) {
      return sendError(res, 'skill, taskSlug, and questionCode are required.', 400);
    }
    await ensurePracticeTables();
    const saved = await savePracticeSubmission(req.user, req.learningStartedAt,
      (createdAt) => savePracticeAttempt(req.user.id, req.body, { createdAt }));
    return sendSuccess(res, saved, 'Saved practice attempt', 201);
  })
);

practiceRouter.get(
  '/community/:questionCode',
  requireStudentPortal,
  asyncHandler(async (req, res) => {
    await ensurePracticeTables();
    const page = communityPageInput(req.query);
    if (!page || req.params.questionCode.length > 64) return sendError(res, 'Choose a valid question and forum page.');
    res.setHeader('Cache-Control', 'private, no-store');
    const posts = await listCommunityAnswers(req.params.questionCode, page);
    return sendSuccess(res, posts, 'Loaded community answers');
  })
);

practiceRouter.post(
  '/community/:questionCode',
  requireStudentPortal,
  requireLiveLearning,
  asyncHandler(async (req, res) => {
    const answerText = String(req.body?.answerText || '').trim();
    const category = req.body?.category ?? 'Forum';
    if (!answerText || answerText.length > 5000 || req.params.questionCode.length > 64 || !['Forum', 'Error', 'Appeared', 'New Ques'].includes(category)) {
      return sendError(res, 'Choose a valid forum post.');
    }
    await ensurePracticeTables();
    const created = await saveLearningChange(req.user.id, req.learningStartedAt,
      () => createCommunityAnswer(req.user, req.params.questionCode, answerText, category));
    return sendSuccess(res, created, 'Posted community answer', 201);
  })
);

practiceRouter.delete('/community/:questionCode/:id', requireStudentPortal, requireLiveLearning, asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  if (!/^\d+$/.test(req.params.id) || id < 1 || id > 0xffffffff || req.params.questionCode.length > 64) return sendError(res, 'Invalid forum post.');
  await ensurePracticeTables();
  const deleted = await saveLearningChange(req.user.id, req.learningStartedAt,
    () => deleteCommunityAnswer(req.user.id, req.params.questionCode, id));
  if (!deleted) return sendError(res, 'Forum post not found.', 404);
  return sendSuccess(res, { deleted: true });
}));

registerCommunityReplyRoutes(practiceRouter, {
  path: '/community/:questionCode/:id/replies', type: 'forum',
  findTopic: (req, id, blocked) => req.params.questionCode.length <= 64 && isVisibleForumPost(req.params.questionCode, id, blocked),
});

practiceRouter.get('/vocab', requireStudentPortal, requireLiveLearning, asyncHandler(async (req, res) => {
  const { track, deck: deckId, search = '', status = 'all', page = '1', download } = req.query;
  if (!['academic', 'core'].includes(track) ||
      (deckId !== undefined && !VOCAB_DECKS.some(deck => deck.id === deckId)) ||
      typeof search !== 'string' || search.length > 80 ||
      !['all', 'known', 'unknown'].includes(status) ||
      typeof page !== 'string' || !/^\d{1,6}$/.test(page) || Number(page) < 1) {
    return sendError(res, 'Choose a valid vocabulary collection and filter.', 400);
  }
  const data = await readVocabulary(req.user.id, track, {
    deckId, search: search.trim().normalize('NFC').toLowerCase().replaceAll('’', "'"), status,
    page: Number(page), exportAll: download === '1',
  });
  return sendSuccess(res, data);
}));

practiceRouter.get('/vocab/word', requireStudentPortal, requireLiveLearning, asyncHandler(async (req, res) => {
  const word = normalizeVocabWord(req.query.word);
  if (!word) return sendError(res, 'Enter one word to review.', 400);
  return sendSuccess(res, await readVocabWord(req.user.id, word));
}));

practiceRouter.patch('/vocab/word', requireStudentPortal, requireLiveLearning, asyncHandler(async (req, res) => {
  const { word: raw, known, saved, note } = req.body ?? {};
  const word = normalizeVocabWord(raw);
  if (!word || (known === undefined && saved === undefined) ||
      (known !== undefined && typeof known !== 'boolean') ||
      (saved !== undefined && typeof saved !== 'boolean') ||
      (note !== undefined && (saved !== true || typeof note !== 'string' || note.length > 500))) {
    return sendError(res, 'Enter one word and a valid vocabulary change.', 400);
  }
  const data = await saveLearningChange(req.user.id, req.learningStartedAt,
    () => updateVocabWord(req.user.id, word, { known, saved, note: note?.trim() }));
  return sendSuccess(res, data);
}));

practiceRouter.get(
  '/dictionary',
  requireStudentPortal,
  asyncHandler(async (req, res) => {
    const cleaned = normalizeVocabWord(req.query.word);
    if (!cleaned) {
      return sendError(res, 'word query parameter is required.', 400);
    }

    const controller = new AbortController();
    res.on('close', () => {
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
