const crypto = require('crypto');
const fs = require('fs/promises');
const path = require('path');
const env = require('../config/env');
const Upload = require('../models/upload.model');
const { AppError } = require('../middleware/error.middleware');
const { LANGUAGES } = require('../utils/constants');
const speechAdapter = require('../services/ai/speech.adapter');
const extractionAdapter = require('../services/ai/extraction.adapter');
const slipAdapter = require('../services/ai/slip.adapter');

const PRIVATE_SLIPS_DIR = path.resolve(__dirname, '../../uploads/slips');

const MIME_EXT = Object.freeze({
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
});

async function transcribeAudio(req, res, next) {
  try {
    if (!req.file) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Audio file is required');
    }

    const language = LANGUAGES.includes(req.body?.language) ? req.body.language : 'en';
    const data = await speechAdapter.transcribe({
      filePath: req.file.path,
      mimetype: req.file.mimetype,
      originalname: req.file.originalname,
      language,
      mockText: req.body?.mockText,
    });

    return res.status(200).json({ success: true, data });
  } catch (err) {
    return next(err);
  } finally {
    if (req.file?.path) {
      await fs.unlink(req.file.path).catch(() => {});
    }
  }
}

async function extractRequestFields(req, res, next) {
  try {
    const data = await extractionAdapter.extractFields(req.body);
    return res.status(200).json({ success: true, data });
  } catch (err) {
    return next(err);
  }
}

async function readDoctorSlip(req, res, next) {
  try {
    if (!req.file || !req.file.buffer) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Slip image file is required');
    }

    const ext = MIME_EXT[req.file.mimetype];
    if (!ext) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Only JPEG, PNG, or WebP images are allowed');
    }

    const language = LANGUAGES.includes(req.body?.language) ? req.body.language : 'en';
    const result = await slipAdapter.readSlip({
      buffer: req.file.buffer,
      mimetype: req.file.mimetype,
      originalname: req.file.originalname,
      language,
    });

    await fs.mkdir(PRIVATE_SLIPS_DIR, { recursive: true });
    const filename = `${crypto.randomUUID()}${ext}`;
    const privatePath = path.join(PRIVATE_SLIPS_DIR, filename);
    await fs.writeFile(privatePath, req.file.buffer);

    const deleteAfter = new Date(Date.now() + env.uploadRetentionHours * 60 * 60 * 1000);
    const uploadDoc = await Upload.create({
      privatePath,
      type: 'slip_photo',
      deleteAfter,
    });

    return res.status(200).json({
      success: true,
      data: {
        ...result,
        uploadId: uploadDoc._id.toString(),
      },
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  transcribeAudio,
  extractRequestFields,
  readDoctorSlip,
  PRIVATE_SLIPS_DIR,
};
