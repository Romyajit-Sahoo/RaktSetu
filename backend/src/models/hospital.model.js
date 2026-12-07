const mongoose = require('mongoose');
const { geoPointSchema } = require('./geoPoint.schema');

const hospitalSchema = new mongoose.Schema(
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
      trim: true,
      default: '',
    },
    location: {
      type: geoPointSchema,
      required: true,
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

hospitalSchema.index({ location: '2dsphere' });
hospitalSchema.index({ name: 1 });
hospitalSchema.index({ mockCode: 1 }, { sparse: true });

module.exports = mongoose.model('Hospital', hospitalSchema);
