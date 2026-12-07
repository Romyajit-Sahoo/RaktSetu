/* global fetch */
const env = require('../../config/env');
const { AppError } = require('../../middleware/error.middleware');
const { withRetry, throwIfRetryableStatus } = require('../../utils/retry');
const { finalizeExtractionOutput } = require('./extraction.adapter');

async function callGeminiVision({ buffer, mimetype, language }) {
  if (!env.geminiApiKey) {
    throw new AppError(502, 'AI_PROVIDER_ERROR', 'Gemini API key is not configured');
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    env.geminiModel
  )}:generateContent?key=${encodeURIComponent(env.geminiApiKey)}`;

  const prompt = [
    'Read this hospital blood requisition slip image and return strict JSON.',
    'Allowed bloodGroup: A+, A-, B+, B-, AB+, AB-, O+, O-, unknown, or null.',
    'Allowed component: whole_blood, prbc, platelets, plasma, unknown, or null.',
    'Allowed units: integer 1..20 or null.',
    'Return ONLY JSON with keys: bloodGroup, component, units, hospital, location, confidence (0..1).',
    `Preferred language context: ${language || 'en'}.`,
  ].join('\n');

  return withRetry(
    async () => {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: prompt },
                {
                  inlineData: {
                    mimeType: mimetype || 'image/jpeg',
                    data: buffer.toString('base64'),
                  },
                },
              ],
            },
          ],
          generationConfig: {
            responseMimeType: 'application/json',
            temperature: 0.1,
          },
        }),
      });

      throwIfRetryableStatus(response, 'Gemini vision');
      if (!response.ok) {
        throw new AppError(502, 'AI_PROVIDER_ERROR', 'Slip vision provider failed');
      }

      const payload = await response.json();
      const rawJsonText = payload?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      try {
        return JSON.parse(rawJsonText);
      } catch {
        throw new AppError(422, 'AI_LOW_CONFIDENCE', 'Could not read slip clearly');
      }
    },
    { maxRetries: 2, baseDelayMs: env.isTest ? 10 : 300 }
  );
}

/**
 * Extracts blood-request fields from an uploaded requisition slip image.
 * User confirmation on screen A7 is always mandatory afterwards.
 */
async function readSlip({ buffer, mimetype, originalname = '', language = 'en' }) {
  if (env.aiMockMode) {
    if (/unreadable|blur/i.test(originalname)) {
      throw new AppError(422, 'AI_LOW_CONFIDENCE', 'Slip image could not be read clearly');
    }

    const mockRaw = {
      bloodGroup: 'O+',
      component: 'prbc',
      units: 2,
      hospital: 'Synthetic Hospital Bhubaneswar Central',
      location: 'Bhubaneswar',
      confidence: 0.79,
      fieldConfidence: {
        bloodGroup: 0.92,
        component: 0.65,
        units: 0.9,
        hospital: 0.85,
      },
    };
    return {
      ...finalizeExtractionOutput(mockRaw),
      provider: 'mock-slip-vision',
    };
  }

  let raw;
  try {
    raw = await callGeminiVision({ buffer, mimetype, language });
  } catch (err) {
    if (err instanceof AppError) {
      throw err;
    }
    throw new AppError(502, 'AI_PROVIDER_ERROR', 'Slip reading service temporarily unavailable');
  }

  return {
    ...finalizeExtractionOutput(raw),
    provider: 'gemini-vision',
  };
}

module.exports = {
  readSlip,
};
