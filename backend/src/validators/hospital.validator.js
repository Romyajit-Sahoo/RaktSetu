const { z } = require('zod');

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

const hospitalSearchQuerySchema = z
  .object({
    q: z.string().trim().max(120).optional().default(''),
    lat: z.coerce.number().min(-90).max(90).optional(),
    lng: z.coerce.number().min(-180).max(180).optional(),
    radiusKm: z.coerce.number().positive().max(200).optional().default(50),
    limit: z.coerce.number().int().min(1).max(50).optional().default(20),
  })
  .refine(
    (data) =>
      (data.lat === undefined && data.lng === undefined) ||
      (data.lat !== undefined && data.lng !== undefined),
    {
      message: 'Both lat and lng must be provided together',
      path: ['lat'],
    }
  );

const hospitalIdParamsSchema = z.object({
  id: z.string().trim().regex(objectIdRegex, 'Invalid hospital id'),
});

module.exports = {
  hospitalSearchQuerySchema,
  hospitalIdParamsSchema,
};
