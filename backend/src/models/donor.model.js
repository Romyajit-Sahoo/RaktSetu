const mongoose = require('mongoose');
const { geoPointSchema } = require('./geoPoint.schema');
const { BLOOD_GROUPS, DONOR_STATUSES, DONOR_SEX_OPTIONS } = require('../utils/constants');

const donorSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
    },
    displayName: {
      type: String,
      trim: true,
      default: '',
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
    bloodGroup: {
      type: String,
      enum: BLOOD_GROUPS,
      required: true,
    },
    sex: {
      type: String,
      enum: DONOR_SEX_OPTIONS,
      default: 'unspecified',
    },
    location: {
      type: geoPointSchema,
      required: true,
    },
    generalArea: {
      type: String,
      trim: true,
      default: '',
    },
    consents: {
      contact: { type: Boolean, default: false },
      location: { type: Boolean, default: false },
      notifications: { type: Boolean, default: false },
    },
    lastDonationDate: {
      type: Date,
      default: null,
    },
    availability: {
      type: Boolean,
      required: true,
      default: true,
    },
    status: {
      type: String,
      enum: DONOR_STATUSES,
      required: true,
      default: 'active',
    },
    pushSubscription: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
  },
  { timestamps: true }
);

donorSchema.index({ location: '2dsphere' });
donorSchema.index({ bloodGroup: 1, availability: 1, status: 1 });
donorSchema.index({ mockCode: 1 }, { sparse: true });

module.exports = mongoose.model('Donor', donorSchema);
