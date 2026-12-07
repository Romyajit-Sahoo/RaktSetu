const { z } = require('zod');
const {
  REQUEST_BLOOD_GROUPS,
  REQUEST_COMPONENTS,
  REQUEST_STATUSES,
  REVIEW_STATUSES,
  URGENCY_LEVELS,
  CREATED_VIA,
  LANGUAGES,
} = require('../utils/constants');

const objectIdRegex = /^[0-9a-fA-F]{24}$/;
const hospitalIdRegex = /^([0-9a-fA-F]{24}|h_[a-z0-9_]+)$/i;
const phoneRegex = /^[0-9]{10,15}$/;

const geoPointInputSchema = z.object({
  type: z.literal('Point').default('Point'),
  coordinates: z
    .tuple([
      z.coerce.number().min(-180, 'Longitude must be >= -180').max(180, 'Longitude must be <= 180'),
      z.coerce.number().min(-90, 'Latitude must be >= -90').max(90, 'Latitude must be <= 90'),
    ])
    .refine(
      ([lng, lat]) => Number.isFinite(lng) && Number.isFinite(lat),
      'Coordinates must be finite [longitude, latitude]'
    ),
});

const createRequestSchema = z.object({
  bloodGroup: z.enum(REQUEST_BLOOD_GROUPS).default('unknown'),
  component: z.enum(REQUEST_COMPONENTS).default('unknown'),
  units: z.coerce.number().int().min(1).max(20).default(1),
  urgency: z.enum(URGENCY_LEVELS).default('urgent'),
  hospital: z
    .object({
      hospitalId: z
        .string()
        .trim()
        .regex(hospitalIdRegex, 'Invalid hospitalId')
        .optional()
        .nullable(),
      name: z.string().trim().max(200).optional(),
    })
    .optional(),
  hospitalId: z.string().trim().regex(hospitalIdRegex, 'Invalid hospitalId').optional().nullable(),
  hospitalName: z.string().trim().max(200).optional(),
  patientLocation: geoPointInputSchema,
  hospitalLocation: geoPointInputSchema.optional().nullable(),
  contactPhone: z.string().trim().regex(phoneRegex, 'Contact phone must be 10 to 15 digits'),
  language: z.enum(LANGUAGES).default('en'),
  createdVia: z.enum(CREATED_VIA).default('form'),
  submittedBy: z
    .object({
      type: z.enum(['self', 'helper']).default('self'),
      helperName: z.string().trim().max(120).optional().default(''),
      helperRole: z.string().trim().max(80).optional().default(''),
      patientAgreed: z.boolean().default(true),
    })
    .optional(),
  notes: z.string().trim().max(500).optional().default(''),
  consentGiven: z
    .boolean()
    .refine((val) => val === true, 'Consent is required before creating a request')
    .optional(),
});

const trackingTokenParamSchema = z.object({
  trackingToken: z.string().trim().min(8, 'Invalid tracking token').max(128),
});

const requestIdParamSchema = z.object({
  id: z.string().trim().regex(objectIdRegex, 'Invalid request id'),
});

const listRequestsQuerySchema = z.object({
  status: z
    .string()
    .trim()
    .optional()
    .refine(
      (val) => !val || val.split(',').every((s) => REQUEST_STATUSES.includes(s.trim())),
      'Invalid status filter'
    ),
  reviewStatus: z.enum(REVIEW_STATUSES).optional(),
  urgency: z.enum(URGENCY_LEVELS).optional(),
  hospitalId: z.string().trim().regex(objectIdRegex, 'Invalid hospitalId').optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const updateStatusSchema = z.object({
  status: z.enum(REQUEST_STATUSES),
  note: z.string().trim().max(500).optional().default(''),
});

const reviewRequestSchema = z.object({
  reviewStatus: z.enum(['reviewed', 'flagged']),
  note: z.string().trim().max(500).optional().default(''),
});

const cancelRequestSchema = z.object({
  trackingToken: z.string().trim().min(8).max(128).optional(),
  reason: z.string().trim().max(300).optional().default(''),
});

module.exports = {
  createRequestSchema,
  trackingTokenParamSchema,
  requestIdParamSchema,
  listRequestsQuerySchema,
  updateStatusSchema,
  reviewRequestSchema,
  cancelRequestSchema,
};
