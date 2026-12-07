const mongoose = require('mongoose');
const { MATCH_STATUSES } = require('../utils/constants');

const donorMatchSchema = new mongoose.Schema(
  {
    requestId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'BloodRequest',
      required: true,
    },
    donorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Donor',
      required: true,
    },
    wave: {
      type: Number,
      required: true,
      default: 1,
    },
    status: {
      type: String,
      enum: MATCH_STATUSES,
      required: true,
      default: 'notified',
    },
    notifiedAt: {
      type: Date,
      default: Date.now,
    },
    respondedAt: {
      type: Date,
      default: null,
    },
    expiresAt: {
      type: Date,
      default: null,
    },
    shareContact: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

donorMatchSchema.index({ requestId: 1, donorId: 1 }, { unique: true });
donorMatchSchema.index({ status: 1, expiresAt: 1 });

module.exports = mongoose.model('DonorMatch', donorMatchSchema);
