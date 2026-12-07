const { z } = require('zod');

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

const approveIdParamSchema = z.object({
  id: z.string().trim().regex(objectIdRegex, 'Invalid entity id'),
});

const approveBodySchema = z.object({
  approved: z.boolean(),
  entityType: z.enum(['user', 'hospital', 'bloodbank']).optional(),
});

const auditLogsQuerySchema = z.object({
  entityId: z.string().trim().max(128).optional(),
  actor: z.string().trim().max(128).optional(),
  action: z.string().trim().max(128).optional(),
  from: z.string().trim().optional(),
  to: z.string().trim().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});

module.exports = {
  approveIdParamSchema,
  approveBodySchema,
  auditLogsQuerySchema,
};
