const express = require('express');
const mongoose = require('mongoose');
const { z } = require('zod');
const validate = require('../middleware/validate.middleware');
const { AppError } = require('../middleware/error.middleware');
const BloodRequest = require('../models/bloodRequest.model');
const Donor = require('../models/donor.model');
const { recordDonorResponse } = require('../services/donorResponse.service');
const { clearMockTimers } = require('../services/mockAutoResponder.service');
const { seed, SAMPLE_MOCK_REQUEST } = require('../seed/seed');

const simulateDonorResponseSchema = z.object({
  requestId: z.string().trim().min(1, 'requestId is required'),
  donorId: z.string().trim().min(1, 'donorId is required'),
  response: z.enum(['willing', 'unavailable']).default('willing'),
  sharePhone: z.boolean().optional().default(false),
});

const resetMockSchema = z.object({
  scenario: z.enum(['no_stock', 'stock_available']).optional().default('no_stock'),
});

const router = express.Router();

router.post(
  '/mock/simulate-donor-response',
  validate(simulateDonorResponseSchema),
  async (req, res, next) => {
    try {
      const { requestId, donorId, response, sharePhone } = req.body;

      const requestDoc = mongoose.Types.ObjectId.isValid(requestId)
        ? await BloodRequest.findById(requestId)
        : await BloodRequest.findOne({ trackingToken: requestId });
      if (!requestDoc) {
        throw new AppError(404, 'NOT_FOUND', 'Blood request not found');
      }

      const donorDoc = mongoose.Types.ObjectId.isValid(donorId)
        ? await Donor.findById(donorId)
        : await Donor.findOne({ mockCode: donorId });
      if (!donorDoc) {
        throw new AppError(404, 'NOT_FOUND', 'Donor not found');
      }

      const data = await recordDonorResponse({
        donorDoc,
        requestDoc,
        actorUser: { id: donorDoc.userId.toString(), role: 'donor' },
        response,
        sharePhoneWithPatient: sharePhone,
      });

      return res.status(200).json({ success: true, data });
    } catch (err) {
      return next(err);
    }
  }
);

router.post('/mock/reset', validate(resetMockSchema), async (req, res, next) => {
  try {
    clearMockTimers();
    const summary = await seed({ scenario: req.body.scenario, resetMockRequests: true });
    return res.status(200).json({
      success: true,
      data: {
        ...summary,
        sampleRequest: SAMPLE_MOCK_REQUEST,
      },
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
