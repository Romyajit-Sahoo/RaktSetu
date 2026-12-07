const mongoose = require('mongoose');
const { CONSENT_TYPES } = require('../utils/constants');

const consentRecordSchema = new mongoose.Schema(
  {
    subjectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    type: {
      type: String,
      enum: CONSENT_TYPES,
      required: true,
    },
    granted: {
      type: Boolean,
      required: true,
    },
    timestamp: {
      type: Date,
      required: true,
      default: Date.now,
    },
    withdrawnAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: false }
);

consentRecordSchema.index({ subjectId: 1, type: 1, timestamp: -1 });

module.exports = mongoose.model('ConsentRecord', consentRecordSchema);
