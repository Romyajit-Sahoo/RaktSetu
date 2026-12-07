const mongoose = require('mongoose');
const { geoPointSchema } = require('./geoPoint.schema');

const bloodBankSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    address: {
      type: String,
      required: true,
      trim: true,
    },
    city: {
      type: String,
      trim: true,
      default: '',
    },
    phone: {
      type: String,
      required: true,
      trim: true,
    },
    location: {
      type: geoPointSchema,
      required: true,
    },
    hospitalId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Hospital',
      default: null,
    },
    verified: {
      type: Boolean,
      required: true,
      default: false,
    },
    mockCode: {
      type: String,
      trim: true,
      default: null,
    },
    isMock: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

bloodBankSchema.index({ location: '2dsphere' });
bloodBankSchema.index({ verified: 1 });
bloodBankSchema.index({ mockCode: 1 }, { sparse: true });

module.exports = mongoose.model('BloodBank', bloodBankSchema);
