const fs = require('fs');
const os = require('os');
const path = require('path');
const express = require('express');
const multer = require('multer');
const validate = require('../middleware/validate.middleware');
const { aiRateLimiter } = require('../middleware/rateLimit.middleware');
const { extractSchema } = require('../validators/ai.validator');
const aiController = require('../controllers/ai.controller');

const AUDIO_TMP_DIR = path.join(os.tmpdir(), 'raktasetu-audio');
fs.mkdirSync(AUDIO_TMP_DIR, { recursive: true });

const audioUpload = multer({
  dest: AUDIO_TMP_DIR,
  limits: { fileSize: 10 * 1024 * 1024 },
});

const slipUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024 },
});

const router = express.Router();

router.use(aiRateLimiter);

router.post('/transcribe', audioUpload.single('audio'), aiController.transcribeAudio);

router.post('/extract', validate(extractSchema), aiController.extractRequestFields);

router.post('/read-slip', slipUpload.single('image'), aiController.readDoctorSlip);

module.exports = router;
