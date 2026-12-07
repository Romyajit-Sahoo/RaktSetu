const mongoose = require('mongoose');
const { UPLOAD_TYPES } = require('../utils/constants');

const uploadSchema = new mongoose.Schema(
  {
    requestId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'BloodRequest',
      default: null,
    },
    privatePath: {
      type: String,
      required: true,
      trim: true,
    },
    type: {
      type: String,
      enum: UPLOAD_TYPES,
      required: true,
      default: 'slip_photo',
    },
    deleteAfter: {
      type: Date,
      required: true,
    },
  },
  { timestamps: true }
);

uploadSchema.index({ deleteAfter: 1 });

module.exports = mongoose.model('Upload', uploadSchema);
