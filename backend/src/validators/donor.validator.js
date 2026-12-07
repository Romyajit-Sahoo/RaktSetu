const { z } = require('zod');
const { BLOOD_GROUPS, DONOR_SEX_OPTIONS } = require('../utils/constants');

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

const geoPointSchema = z.object({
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

const registerDonorSchema = z.object({
  bloodGroup: z.enum(BLOOD_GROUPS),
  sex: z.enum(DONOR_SEX_OPTIONS).optional().default('unspecified'),
  location: geoPointSchema,
  generalArea: z.string().trim().max(160).optional().default(''),
  lastDonationDate: z
    .union([z.string().trim().min(4), z.date(), z.null()])
    .optional()
    .nullable(),
  consents: z.object({
    contact: z.boolean().default(false),
    location: z.boolean().default(false),
    notifications: z.boolean().default(false),
  }),
});

const updateConsentSchema = z
  .object({
    contact: z.boolean().optional(),
    location: z.boolean().optional(),
    notifications: z.boolean().optional(),
  })
  .refine(
    (data) =>
      typeof data.contact === 'boolean' ||
      typeof data.location === 'boolean' ||
      typeof data.notifications === 'boolean',
    'At least one consent field must be provided'
  );

const updateAvailabilitySchema = z.object({
  availability: z.boolean(),
});

const donorIdParamSchema = z.object({
  id: z.string().trim().regex(objectIdRegex, 'Invalid donor id'),
});

const matchRequestIdParamSchema = z.object({
  requestId: z.string().trim().regex(objectIdRegex, 'Invalid request id'),
});

const donorResponseSchema = z.object({
  requestRef: z.string().trim().min(4).max(128),
  response: z.enum(['willing', 'unavailable']),
  sharePhoneWithPatient: z.boolean().optional().default(false),
});

const rawSubscriptionSchema = z.object({
  endpoint: z.string().trim().url('Invalid push endpoint URL'),
  keys: z
    .object({
      p256dh: z.string().trim().min(1),
      auth: z.string().trim().min(1),
    })
    .passthrough(),
});

const pushSubscriptionSchema = z.union([
  z.object({ subscription: rawSubscriptionSchema }),
  rawSubscriptionSchema,
]);

module.exports = {
  registerDonorSchema,
  updateConsentSchema,
  updateAvailabilitySchema,
  donorIdParamSchema,
  matchRequestIdParamSchema,
  donorResponseSchema,
  pushSubscriptionSchema,
};
