const { z } = require('zod');
const { LANGUAGES, REQUEST_BLOOD_GROUPS, REQUEST_COMPONENTS } = require('../utils/constants');

const extractSchema = z.object({
  text: z.string().trim().min(1, 'Transcript text is required').max(1500),
  language: z.enum(LANGUAGES).optional().default('en'),
  context: z
    .object({
      alreadyKnown: z
        .object({
          bloodGroup: z.enum(REQUEST_BLOOD_GROUPS).nullable().optional(),
          component: z.enum(REQUEST_COMPONENTS).nullable().optional(),
          units: z.coerce.number().int().min(1).max(20).nullable().optional(),
          hospital: z.string().trim().max(200).nullable().optional(),
          location: z.string().trim().max(200).nullable().optional(),
        })
        .optional(),
    })
    .optional(),
});

module.exports = {
  extractSchema,
};
