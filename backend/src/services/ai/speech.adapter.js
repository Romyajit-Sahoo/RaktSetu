/* global fetch, FormData, Blob */
const fs = require('fs/promises');
const env = require('../../config/env');
const { AppError } = require('../../middleware/error.middleware');
const { withRetry, throwIfRetryableStatus } = require('../../utils/retry');

const WHISPER_SUPPORTED_LANGUAGES = new Set(['en', 'hi']);

const MOCK_TRANSCRIPTS = Object.freeze({
  en: 'O positive, 2 units, PRBC, Synthetic Hospital Bhubaneswar Central',
  hi: 'मुझे ओ पॉजिटिव, 2 यूनिट लाल रक्त कण, AIIMS भुवनेश्वर के लिए चाहिए',
  or: 'ମୋତେ ଓ ପଜିଟିଭ୍ ୨ ୟୁନିଟ୍ ରକ୍ତ ଏମ୍ସ ଭୁବନେଶ୍ୱର ପାଇଁ ଦରକାର',
});

async function callWhisperFlow({ filePath, mimetype, originalname, language }) {
  if (!env.sttApiUrl || !env.sttApiKey) {
    throw new AppError(502, 'AI_PROVIDER_ERROR', 'Speech provider is not configured');
  }

  const fileBuffer = await fs.readFile(filePath);
  const blob = new Blob([fileBuffer], { type: mimetype || 'audio/webm' });
  const formData = new FormData();
  formData.append('file', blob, originalname || 'recording.webm');
  if (env.sttModel) {
    formData.append('model', env.sttModel);
  }
  // Groq/OpenAI Whisper rejects 'or' as an unsupported ISO-639-1 code; omit it so Whisper auto-detects or falls back.
  if (WHISPER_SUPPORTED_LANGUAGES.has(language)) {
    formData.append('language', language);
  }

  return withRetry(
    async () => {
      const response = await fetch(env.sttApiUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.sttApiKey}`,
        },
        body: formData,
      });

      throwIfRetryableStatus(response, 'Speech provider');
      if (!response.ok) {
        throw new AppError(502, 'AI_PROVIDER_ERROR', 'Speech provider request failed');
      }

      const data = await response.json();
      const text = String(data?.text || data?.transcript || '').trim();
      if (!text) {
        throw new AppError(422, 'AI_LOW_CONFIDENCE', 'Could not transcribe audio clearly');
      }

      return {
        text,
        provider: env.sttProvider || 'whisper-flow',
        confidence: typeof data?.confidence === 'number' ? data.confidence : 0.85,
      };
    },
    { maxRetries: 2, baseDelayMs: env.isTest ? 10 : 300 }
  );
}

async function callIndicConformerFallback({ filePath, mimetype, originalname }) {
  if (!env.indicConformerUrl) {
    return null;
  }

  const fileBuffer = await fs.readFile(filePath);
  const blob = new Blob([fileBuffer], { type: mimetype || 'audio/webm' });
  const formData = new FormData();
  formData.append('audio', blob, originalname || 'recording.webm');
  formData.append('language', 'or');

  const response = await fetch(`${env.indicConformerUrl.replace(/\/$/, '')}/transcribe`, {
    method: 'POST',
    body: formData,
  });

  if (!response.ok) {
    return null;
  }
  const data = await response.json();
  const text = String(data?.text || '').trim();
  if (!text) return null;

  return {
    text,
    provider: 'indic-conformer',
    confidence: typeof data?.confidence === 'number' ? data.confidence : 0.8,
  };
}

/**
 * Swappable speech-to-text adapter.
 * Uses Whisper Flow primary, IndicConformer fallback for Odia, and deterministic mock mode when enabled.
 */
async function transcribe({ filePath, mimetype, originalname, language = 'en', mockText = '' }) {
  if (env.aiMockMode) {
    const text = String(mockText || '').trim() || MOCK_TRANSCRIPTS[language] || MOCK_TRANSCRIPTS.en;
    return {
      text,
      provider: 'mock-stt',
      confidence: 0.9,
    };
  }

  try {
    const result = await callWhisperFlow({ filePath, mimetype, originalname, language });
    if (language === 'or' && result.confidence < env.aiConfidenceThreshold) {
      const fallback = await callIndicConformerFallback({ filePath, mimetype, originalname });
      if (fallback) return fallback;
    }
    return result;
  } catch (err) {
    if (language === 'or') {
      const fallback = await callIndicConformerFallback({ filePath, mimetype, originalname });
      if (fallback) return fallback;
    }
    if (err instanceof AppError) {
      throw err;
    }
    throw new AppError(502, 'AI_PROVIDER_ERROR', 'Speech transcription service failed');
  }
}

module.exports = {
  transcribe,
  MOCK_TRANSCRIPTS,
};
