const mongoose = require('mongoose');
const { geoPointSchema } = require('./geoPoint.schema');
const {
  REQUEST_BLOOD_GROUPS,
  REQUEST_COMPONENTS,
  URGENCY_LEVELS,
  REQUEST_STATUSES,
  REVIEW_STATUSES,
  CREATED_VIA,
  LANGUAGES,
} = require('../utils/constants');

const submittedBySchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: ['self', 'helper'],
      required: true,
      default: 'self',
    },
    helperName: {
      type: String,
      trim: true,
      default: '',
    },
    helperRole: {
      type: String,
      trim: true,
      default: '',
    },
    patientAgreed: {
      type: Boolean,
      default: true,
    },
  },
  { _id: false }
);

const alertWaveSchema = new mongoose.Schema(
  {
    wave: { type: Number, required: true },
    sentAt: { type: Date, required: true },
    radiusKm: { type: Number, required: true },
    alertedCount: { type: Number, required: true },
  },
  { _id: false }
);

const bloodRequestSchema = new mongoose.Schema(
  {
    trackingToken: {
      type: String,
      required: true,
      trim: true,
    },
    bloodGroup: {
      type: String,
      enum: REQUEST_BLOOD_GROUPS,
      required: true,
    },
    component: {
      type: String,
      enum: REQUEST_COMPONENTS,
      required: true,
    },
    units: {
      type: Number,
      required: true,
      min: 1,
      max: 20,
      default: 1,
    },
    urgency: {
      type: String,
      enum: URGENCY_LEVELS,
      required: true,
      default: 'urgent',
    },
    hospitalId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Hospital',
      default: null,
    },
    hospitalName: {
      type: String,
      trim: true,
      default: '',
    },
    patientLocation: {
      type: geoPointSchema,
      required: true,
    },
    hospitalLocation: {
      type: geoPointSchema,
      required: false,
      default: undefined,
    },
    status: {
      type: String,
      enum: REQUEST_STATUSES,
      required: true,
      default: 'submitted',
    },
    createdVia: {
      type: String,
      enum: CREATED_VIA,
      required: true,
      default: 'form',
    },
    submittedBy: {
      type: submittedBySchema,
      default: () => ({ type: 'self', patientAgreed: true }),
    },
    contactPhone: {
      type: String,
      required: true,
      trim: true,
    },
    language: {
      type: String,
      enum: LANGUAGES,
      required: true,
      default: 'en',
    },
    notes: {
      type: String,
      trim: true,
      default: '',
    },
    verifiedAt: {
      type: Date,
      default: null,
    },
    reviewStatus: {
      type: String,
      enum: REVIEW_STATUSES,
      required: true,
      default: 'unreviewed',
    },
    reviewedAt: {
      type: Date,
      default: null,
    },
    flaggedAt: {
      type: Date,
      default: null,
    },
    alertWaves: {
      type: [alertWaveSchema],
      default: [],
    },
    lastAlertAt: {
      type: Date,
      default: null,
    },
    donorAlertsRequestedBy: {
      ip: { type: String, default: '' },
      phone: { type: String, default: '' },
    },
    isMock: {
      type: Boolean,
      default: false,
    },
    escalatedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

bloodRequestSchema.index({ trackingToken: 1 }, { unique: true });
bloodRequestSchema.index({ patientLocation: '2dsphere' });
bloodRequestSchema.index({ hospitalLocation: '2dsphere' }, { sparse: true });
bloodRequestSchema.index({ status: 1, hospitalId: 1, createdAt: -1 });
bloodRequestSchema.index({ 'donorAlertsRequestedBy.phone': 1, lastAlertAt: -1 });
bloodRequestSchema.index({ 'donorAlertsRequestedBy.ip': 1, lastAlertAt: -1 });

module.exports = mongoose.model('BloodRequest', bloodRequestSchema);
