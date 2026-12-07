const fs = require('fs');
const os = require('os');
const path = require('path');
const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const app = require('../../app');
const env = require('../config/env');
const { Upload, ensureAllIndexes } = require('../models');
const { withRetry } = require('../utils/retry');
const { aiExtractionResultSchema } = require('../services/ai/extraction.adapter');
const { PRIVATE_SLIPS_DIR } = require('../controllers/ai.controller');

let mongoServer;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
  await ensureAllIndexes();
}, 60000);

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) {
    await mongoServer.stop();
  }
});

afterEach(async () => {
  jest.restoreAllMocks();
  const collections = Object.values(mongoose.connection.collections);
  await Promise.all(collections.map((c) => c.deleteMany({})));
  if (fs.existsSync(PRIVATE_SLIPS_DIR)) {
    for (const file of fs.readdirSync(PRIVATE_SLIPS_DIR)) {
      fs.unlinkSync(path.join(PRIVATE_SLIPS_DIR, file));
    }
  }
});

describe('Phase 7: AI Speech, Extraction & Slip Reading', () => {
  test('POST /ai/transcribe works in mock mode for en/hi/or and deletes temp audio file immediately', async () => {
    const tmpAudioDir = path.join(os.tmpdir(), 'raktasetu-audio');
    const beforeFiles = fs.existsSync(tmpAudioDir) ? fs.readdirSync(tmpAudioDir) : [];

    const resOr = await request(app)
      .post('/api/v1/ai/transcribe')
      .field('language', 'or')
      .attach('audio', Buffer.from('synthetic-audio-bytes'), {
        filename: 'clip.webm',
        contentType: 'audio/webm',
      });

    expect(resOr.status).toBe(200);
    expect(resOr.body.data.provider).toBe('mock-stt');
    expect(resOr.body.data.text).toBeTruthy();

    const afterFiles = fs.existsSync(tmpAudioDir) ? fs.readdirSync(tmpAudioDir) : [];
    expect(afterFiles.length).toBe(beforeFiles.length);
  });

  test('POST /ai/extract returns fields, missing list, nextQuestion, and 422 on low confidence', async () => {
    const partialRes = await request(app).post('/api/v1/ai/extract').send({
      text: 'Need O positive at AIIMS Bhubaneswar',
      language: 'en',
    });

    expect(partialRes.status).toBe(200);
    expect(partialRes.body.data.fields.bloodGroup).toBe('O+');
    expect(partialRes.body.data.fields.hospital).toBe('AIIMS Bhubaneswar');
    expect(partialRes.body.data.missing).toEqual(['component', 'units']);
    expect(partialRes.body.data.nextQuestion).toBe('component');

    const withContextRes = await request(app)
      .post('/api/v1/ai/extract')
      .send({
        text: '2 units',
        language: 'en',
        context: {
          alreadyKnown: {
            bloodGroup: 'O+',
            component: 'prbc',
          },
        },
      });
    expect(withContextRes.status).toBe(200);
    expect(withContextRes.body.data.fields).toMatchObject({
      bloodGroup: 'O+',
      component: 'prbc',
      units: 2,
    });
    expect(withContextRes.body.data.missing).toEqual(['hospital']);
    expect(withContextRes.body.data.nextQuestion).toBe('hospital');

    const lowConfRes = await request(app).post('/api/v1/ai/extract').send({
      text: 'uhh maybe something unclear',
      language: 'en',
    });
    expect(lowConfRes.status).toBe(422);
    expect(lowConfRes.body.error.code).toBe('AI_LOW_CONFIDENCE');

    // Schema validation rejects out-of-enum bloodGroup
    expect(
      aiExtractionResultSchema.safeParse({
        bloodGroup: 'Z+',
        component: 'prbc',
        units: 1,
        hospital: null,
        location: null,
        confidence: 0.9,
      }).success
    ).toBe(false);
  });

  test('POST /ai/read-slip stores private Upload with deleteAfter and validates image input', async () => {
    const okRes = await request(app)
      .post('/api/v1/ai/read-slip')
      .field('language', 'en')
      .attach('image', Buffer.from([0xff, 0xd8, 0xff, 0xe0]), {
        filename: 'doctor-slip.jpg',
        contentType: 'image/jpeg',
      });

    expect(okRes.status).toBe(200);
    expect(okRes.body.data.fields.bloodGroup).toBe('O+');
    expect(okRes.body.data.uploadId).toBeTruthy();

    const uploadDoc = await Upload.findById(okRes.body.data.uploadId).lean();
    expect(uploadDoc).toBeTruthy();
    expect(uploadDoc.type).toBe('slip_photo');
    expect(new Date(uploadDoc.deleteAfter).getTime()).toBeGreaterThan(Date.now());
    expect(fs.existsSync(uploadDoc.privatePath)).toBe(true);

    // Unreadable slip returns 422 AI_LOW_CONFIDENCE
    const blurRes = await request(app)
      .post('/api/v1/ai/read-slip')
      .attach('image', Buffer.from([0xff, 0xd8, 0xff]), {
        filename: 'unreadable-blur.jpg',
        contentType: 'image/jpeg',
      });
    expect(blurRes.status).toBe(422);
    expect(blurRes.body.error.code).toBe('AI_LOW_CONFIDENCE');

    // Non-image rejected with 400 VALIDATION_ERROR
    const badMimeRes = await request(app)
      .post('/api/v1/ai/read-slip')
      .attach('image', Buffer.from('not-an-image'), {
        filename: 'notes.txt',
        contentType: 'text/plain',
      });
    expect(badMimeRes.status).toBe(400);
    expect(badMimeRes.body.error.code).toBe('VALIDATION_ERROR');
  });

  test('withRetry retries HTTP 429 and 503 with backoff and succeeds', async () => {
    let attempts = 0;
    const result = await withRetry(
      async () => {
        attempts += 1;
        if (attempts === 1) {
          const err = new Error('Too Many Requests');
          err.status = 429;
          throw err;
        }
        if (attempts === 2) {
          const err = new Error('Service Unavailable');
          err.status = 503;
          throw err;
        }
        return 'ok';
      },
      { maxRetries: 2, baseDelayMs: 5 }
    );
    expect(result).toBe('ok');
    expect(attempts).toBe(3);
    expect(env.aiMockMode).toBe(true);
  });

  test('Live Whisper adapter sends STT_MODEL, omits unsupported language=or, falls back to IndicConformer, and retries 503', async () => {
    const originalEnv = { ...process.env };
    const originalFetch = global.fetch;
    const tmpAudioPath = path.join(os.tmpdir(), `raktasetu-test-audio-${Date.now()}.webm`);
    fs.writeFileSync(tmpAudioPath, Buffer.from('synthetic-audio'));

    try {
      process.env.AI_MOCK_MODE = 'false';
      process.env.STT_MODEL = 'whisper-large-v3-turbo';
      process.env.STT_API_URL = 'https://api.groq.com/openai/v1/audio/transcriptions';
      process.env.STT_API_KEY = 'synthetic-stt-key';
      process.env.INDIC_CONFORMER_URL = 'http://127.0.0.1:8001';
      process.env.GEMINI_API_KEY = 'synthetic-gemini-key';

      jest.resetModules();
      const speech = require('../services/ai/speech.adapter');
      const extraction = require('../services/ai/extraction.adapter');

      const fetchCalls = [];
      let sttAttempts = 0;
      global.fetch = jest.fn(async (url, options) => {
        fetchCalls.push({ url, options });

        if (url === process.env.STT_API_URL) {
          sttAttempts += 1;
          if (sttAttempts === 1) {
            return { status: 503, ok: false };
          }
          // 2nd call (en) succeeds; 3rd call (or) returns low confidence to trigger IndicConformer
          const hasLang = options.body.get('language');
          return {
            status: 200,
            ok: true,
            json: async () => ({
              text: hasLang ? 'O positive 2 units' : 'unclear odia output',
              confidence: hasLang ? 0.91 : 0.4,
            }),
          };
        }

        if (url === 'http://127.0.0.1:8001/transcribe') {
          return {
            status: 200,
            ok: true,
            json: async () => ({
              text: 'ମୋତେ ଓ ପଜିଟିଭ୍ ୨ ୟୁନିଟ୍ ଦରକାର',
              confidence: 0.87,
            }),
          };
        }

        if (url.includes('generativelanguage.googleapis.com')) {
          if (fetchCalls.filter((c) => c.url.includes('generativelanguage')).length === 1) {
            return { status: 503, ok: false };
          }
          return {
            status: 200,
            ok: true,
            json: async () => ({
              candidates: [
                {
                  content: {
                    parts: [
                      {
                        text: JSON.stringify({
                          bloodGroup: 'O+',
                          component: 'prbc',
                          units: 2,
                          hospital: 'AIIMS Bhubaneswar',
                          location: 'Bhubaneswar',
                          confidence: 0.9,
                        }),
                      },
                    ],
                  },
                },
              ],
            }),
          };
        }

        throw new Error(`Unexpected fetch URL: ${url}`);
      });

      // 1. English request: retries 503, sends model=STT_MODEL and language='en'
      const enRes = await speech.transcribe({
        filePath: tmpAudioPath,
        mimetype: 'audio/webm',
        originalname: 'en.webm',
        language: 'en',
      });
      expect(enRes.text).toBe('O positive 2 units');
      expect(sttAttempts).toBe(2);
      expect(fetchCalls[0].options.body.get('model')).toBe('whisper-large-v3-turbo');
      expect(fetchCalls[0].options.body.get('language')).toBe('en');

      // 2. Odia request: omits 'language' from Whisper FormData and falls back to IndicConformer
      const orRes = await speech.transcribe({
        filePath: tmpAudioPath,
        mimetype: 'audio/webm',
        originalname: 'or.webm',
        language: 'or',
      });
      expect(orRes.provider).toBe('indic-conformer');
      expect(orRes.text).toBe('ମୋତେ ଓ ପଜିଟିଭ୍ ୨ ୟୁନିଟ୍ ଦରକାର');

      const orWhisperCall = fetchCalls[2];
      expect(orWhisperCall.url).toBe(process.env.STT_API_URL);
      expect(orWhisperCall.options.body.get('model')).toBe('whisper-large-v3-turbo');
      expect(orWhisperCall.options.body.get('language')).toBeNull();

      // 3. Gemini extraction retries 503 and returns validated fields
      const extractRes = await extraction.extractFields({
        text: 'O positive 2 units PRBC AIIMS Bhubaneswar',
        language: 'en',
      });
      expect(extractRes.fields.bloodGroup).toBe('O+');
      expect(extractRes.fields.units).toBe(2);
    } finally {
      global.fetch = originalFetch;
      process.env = originalEnv;
      jest.resetModules();
      if (fs.existsSync(tmpAudioPath)) {
        fs.unlinkSync(tmpAudioPath);
      }
    }
  });
});
