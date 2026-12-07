/* global fetch */
const { z } = require('zod');
const env = require('../../config/env');
const { AppError } = require('../../middleware/error.middleware');
const { REQUEST_BLOOD_GROUPS, REQUEST_COMPONENTS } = require('../../utils/constants');
const { withRetry, throwIfRetryableStatus } = require('../../utils/retry');

const QUESTION_ORDER = ['bloodGroup', 'component', 'units', 'hospital'];

const aiExtractionResultSchema = z.object({
  bloodGroup: z.enum(REQUEST_BLOOD_GROUPS).nullable().default(null),
  component: z.enum(REQUEST_COMPONENTS).nullable().default(null),
  units: z.number().int().min(1).max(20).nullable().default(null),
  hospital: z.string().trim().min(1).max(200).nullable().default(null),
  location: z.string().trim().min(1).max(200).nullable().default(null),
  confidence: z.number().min(0).max(1),
  fieldConfidence: z
    .object({
      bloodGroup: z.number().min(0).max(1).optional(),
      component: z.number().min(0).max(1).optional(),
      units: z.number().min(0).max(1).optional(),
      hospital: z.number().min(0).max(1).optional(),
    })
    .optional(),
});

const BLOOD_GROUP_PATTERNS = [
  { group: 'AB+', regex: /\b(ab\s*\+|ab\s*positive|एबी\s*पॉजिटिव|ଏବି\s*ପଜିଟିଭ)/i },
  { group: 'AB-', regex: /\b(ab\s*-|ab\s*negative|एबी\s*नेगेटिव|ଏବି\s*ନେଗେଟିଭ)/i },
  { group: 'A+', regex: /\b(a\s*\+|a\s*positive|ए\s*पॉजिटिव|ଏ\s*ପଜିଟିଭ)/i },
  { group: 'A-', regex: /\b(a\s*-|a\s*negative|ए\s*नेगेटिव|ଏ\s*ନେଗେଟିଭ)/i },
  { group: 'B+', regex: /\b(b\s*\+|b\s*positive|बी\s*पॉजिटिव|ବି\s*ପଜିଟିଭ)/i },
  { group: 'B-', regex: /\b(b\s*-|b\s*negative|बी\s*नेगेटिव|ବି\s*ନେଗେଟିଭ)/i },
  { group: 'O+', regex: /\b(o\s*\+|o\s*positive|ओ\s*पॉजिटिव|ଓ\s*ପଜିଟିଭ)/i },
  { group: 'O-', regex: /\b(o\s*-|o\s*negative|ओ\s*नेगेटिव|ଓ\s*ନେଗେଟିଭ)/i },
];

const COMPONENT_PATTERNS = [
  { component: 'prbc', regex: /(prbc|packed\s*red|red\s*cell|लाल\s*रक्त\s*कण|ଆରବିସି)/i },
  { component: 'platelets', regex: /(platelet|प्लेटलेट|ପ୍ଲେଟଲେଟ୍)/i },
  { component: 'plasma', regex: /(plasma|प्लाज्मा|ପ୍ଲାଜମା)/i },
  { component: 'whole_blood', regex: /(whole\s*blood|पूर्ण\s*रक्त|ସମ୍ପୂର୍ଣ୍ଣ\s*ରକ୍ତ)/i },
];

const KNOWN_HOSPITALS = [
  { name: 'AIIMS Bhubaneswar', regex: /(aiims|एम्स|ଏମ୍ସ)/i },
  {
    name: 'Synthetic Hospital Bhubaneswar Central',
    regex: /(synthetic\s*hospital\s*bhubaneswar|capital\s*hospital|unit\s*6)/i,
  },
  { name: 'Synthetic Hospital Patrapada', regex: /patrapada/i },
  { name: 'Synthetic Hospital Patia', regex: /patia/i },
  { name: 'Synthetic Hospital Cuttack SCB Area', regex: /(cuttack|scb|कटक|କଟକ)/i },
];

const ODIA_DIGITS = {
  '୦': '0',
  '୧': '1',
  '୨': '2',
  '୩': '3',
  '୪': '4',
  '୫': '5',
  '୬': '6',
  '୭': '7',
  '୮': '8',
  '୯': '9',
};

function normalizeDigits(text) {
  return String(text || '').replace(/[୦-୯]/g, (ch) => ODIA_DIGITS[ch] || ch);
}

function mockExtractFromText(text) {
  const normalized = normalizeDigits(text);
  let bloodGroup = null;
  for (const item of BLOOD_GROUP_PATTERNS) {
    if (item.regex.test(normalized)) {
      bloodGroup = item.group;
      break;
    }
  }

  let component = null;
  for (const item of COMPONENT_PATTERNS) {
    if (item.regex.test(normalized)) {
      component = item.component;
      break;
    }
  }

  let units = null;
  const unitsMatch = normalized.match(/(\d{1,2})\s*(unit|units|यूनिट|ୟୁନିଟ୍|bag|bags)/i);
  if (unitsMatch) {
    const parsedUnits = Number.parseInt(unitsMatch[1], 10);
    if (parsedUnits >= 1 && parsedUnits <= 20) {
      units = parsedUnits;
    }
  }

  let hospital = null;
  for (const h of KNOWN_HOSPITALS) {
    if (h.regex.test(normalized)) {
      hospital = h.name;
      break;
    }
  }

  const location = /cuttack|कटक|କଟକ/i.test(normalized)
    ? 'Cuttack'
    : /bhubaneswar|भुवनेश्वर|ଭୁବନେଶ୍ୱର/i.test(normalized)
      ? 'Bhubaneswar'
      : null;

  const foundCount = [bloodGroup, component, units, hospital].filter((v) => v !== null).length;
  const confidence = foundCount === 0 ? 0.35 : foundCount === 1 ? 0.68 : 0.88;

  const fieldConfidence = {
    ...(bloodGroup ? { bloodGroup: 0.9 } : {}),
    ...(component ? { component: 0.85 } : {}),
    ...(units ? { units: 0.9 } : {}),
    ...(hospital ? { hospital: 0.8 } : {}),
  };

  return {
    bloodGroup,
    component,
    units,
    hospital,
    location,
    confidence,
    fieldConfidence,
  };
}

async function callGeminiExtraction({ text, language, alreadyKnown }) {
  if (!env.geminiApiKey) {
    throw new AppError(502, 'AI_PROVIDER_ERROR', 'Gemini API key is not configured');
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    env.geminiModel
  )}:generateContent?key=${encodeURIComponent(env.geminiApiKey)}`;

  const prompt = [
    'Extract blood request fields from the user message as strict JSON.',
    'Allowed bloodGroup: A+, A-, B+, B-, AB+, AB-, O+, O-, unknown, or null.',
    'Allowed component: whole_blood, prbc, platelets, plasma, unknown, or null.',
    'Allowed units: integer 1..20 or null.',
    'Return ONLY JSON with keys: bloodGroup, component, units, hospital, location, confidence (0..1).',
    `Language: ${language || 'en'}. Already known: ${JSON.stringify(alreadyKnown || {})}.`,
    `Message: ${text}`,
  ].join('\n');

  return withRetry(
    async () => {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            responseMimeType: 'application/json',
            temperature: 0.1,
          },
        }),
      });

      throwIfRetryableStatus(response, 'Gemini');
      if (!response.ok) {
        throw new AppError(502, 'AI_PROVIDER_ERROR', 'Extraction provider request failed');
      }

      const payload = await response.json();
      const rawJsonText = payload?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      let parsed;
      try {
        parsed = JSON.parse(rawJsonText);
      } catch {
        throw new AppError(422, 'AI_LOW_CONFIDENCE', 'Extraction output was not valid JSON');
      }
      return parsed;
    },
    { maxRetries: 2, baseDelayMs: env.isTest ? 10 : 300 }
  );
}

function normalizeRawExtraction(rawOutput) {
  if (!rawOutput || typeof rawOutput !== 'object') {
    return rawOutput;
  }
  const normalized = { ...rawOutput };

  if (typeof normalized.bloodGroup === 'string') {
    const bg = normalized.bloodGroup.trim();
    if (REQUEST_BLOOD_GROUPS.includes(bg)) {
      normalized.bloodGroup = bg;
    } else {
      const matchedBg = BLOOD_GROUP_PATTERNS.find((p) => p.regex.test(bg));
      if (matchedBg) normalized.bloodGroup = matchedBg.group;
    }
  }

  if (typeof normalized.component === 'string') {
    const comp = normalized.component.trim().toLowerCase();
    if (REQUEST_COMPONENTS.includes(comp)) {
      normalized.component = comp;
    } else {
      const matchedComp = COMPONENT_PATTERNS.find((p) => p.regex.test(comp));
      if (matchedComp) normalized.component = matchedComp.component;
    }
  }

  if (typeof normalized.units === 'string') {
    const numMatch = normalizeDigits(normalized.units).match(/\d{1,2}/);
    normalized.units = numMatch ? Number.parseInt(numMatch[0], 10) : null;
  }

  if (typeof normalized.confidence === 'string') {
    const conf = Number.parseFloat(normalized.confidence);
    normalized.confidence = Number.isFinite(conf) ? conf : 0;
  }

  return normalized;
}

function finalizeExtractionOutput(rawOutput, alreadyKnown = {}) {
  const validated = aiExtractionResultSchema.safeParse(normalizeRawExtraction(rawOutput));
  if (!validated.success) {
    throw new AppError(422, 'AI_LOW_CONFIDENCE', 'AI output failed safety schema validation');
  }

  const parsed = validated.data;
  if (parsed.confidence < env.aiConfidenceThreshold) {
    throw new AppError(422, 'AI_LOW_CONFIDENCE', 'Could not understand reliably; please confirm');
  }

  const fields = {
    bloodGroup: alreadyKnown.bloodGroup || parsed.bloodGroup || null,
    component: alreadyKnown.component || parsed.component || null,
    units: alreadyKnown.units ?? parsed.units ?? null,
    hospital: alreadyKnown.hospital || parsed.hospital || null,
    location: alreadyKnown.location || parsed.location || null,
  };

  const missing = QUESTION_ORDER.filter((key) => fields[key] === null || fields[key] === '');
  const nextQuestion = missing[0] || null;

  const lowConfidenceFields = [];
  if (parsed.confidence < 0.78) {
    for (const key of QUESTION_ORDER) {
      if (fields[key] !== null) {
        lowConfidenceFields.push(key);
      }
    }
  } else if (parsed.fieldConfidence) {
    for (const [key, score] of Object.entries(parsed.fieldConfidence)) {
      if (typeof score === 'number' && score < 0.75 && fields[key] !== null) {
        lowConfidenceFields.push(key);
      }
    }
  }

  return {
    fields,
    missing,
    nextQuestion,
    confidence: parsed.confidence,
    lowConfidenceFields,
  };
}

/**
 * Extracts structured blood-request fields from speech transcript or OCR text.
 * Validates against Zod schema and raises 422 AI_LOW_CONFIDENCE when unsure.
 */
async function extractFields({ text, language = 'en', context = {} }) {
  const alreadyKnown = context?.alreadyKnown || {};
  let rawOutput;
  if (env.aiMockMode) {
    rawOutput = mockExtractFromText(text);
  } else {
    try {
      rawOutput = await callGeminiExtraction({ text, language, alreadyKnown });
    } catch (err) {
      if (err instanceof AppError) {
        throw err;
      }
      throw new AppError(502, 'AI_PROVIDER_ERROR', 'Extraction service temporarily unavailable');
    }
  }

  return finalizeExtractionOutput(rawOutput, alreadyKnown);
}

module.exports = {
  extractFields,
  finalizeExtractionOutput,
  aiExtractionResultSchema,
};
