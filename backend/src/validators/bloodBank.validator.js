const { z } = require('zod');
const {
  BLOOD_GROUPS,
  COMPONENTS,
  REQUEST_BLOOD_GROUPS,
  REQUEST_COMPONENTS,
} = require('../utils/constants');

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

const bloodBankSearchQuerySchema = z.object({
  bloodGroup: z.enum(REQUEST_BLOOD_GROUPS).optional().default('unknown'),
  component: z.enum(REQUEST_COMPONENTS).optional().default('unknown'),
  units: z.coerce.number().int().min(1).max(20).optional().default(1),
  lat: z.coerce.number().min(-90, 'lat must be >= -90').max(90, 'lat must be <= 90'),
  lng: z.coerce.number().min(-180, 'lng must be >= -180').max(180, 'lng must be <= 180'),
  radiusKm: z.coerce.number().positive('radiusKm must be positive').max(200).optional().default(25),
});

const updateInventorySchema = z.object({
  bloodBankId: z.string().trim().regex(objectIdRegex, 'Invalid bloodBankId'),
  bloodGroup: z.enum(BLOOD_GROUPS),
  component: z.enum(COMPONENTS),
  unitsAvailable: z.coerce.number().int().min(0).max(500),
});

const confirmRequestIdParamSchema = z.object({
  requestId: z.string().trim().regex(objectIdRegex, 'Invalid requestId'),
});

const confirmAvailabilitySchema = z.object({
  available: z.boolean().default(true),
  unitsAvailable: z.coerce.number().int().min(0).max(500).optional(),
  note: z.string().trim().max(300).optional().default(''),
});

module.exports = {
  bloodBankSearchQuerySchema,
  updateInventorySchema,
  confirmRequestIdParamSchema,
  confirmAvailabilitySchema,
};
