const { z } = require('zod');
const { ROLES } = require('../utils/constants');

const objectIdRegex = /^[0-9a-fA-F]{24}$/;
const phoneRegex = /^[0-9]{10,15}$/;

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(120),
  phone: z.string().trim().regex(phoneRegex, 'Phone must be 10 to 15 digits'),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
  role: z.enum(ROLES),
  hospitalId: z.string().trim().regex(objectIdRegex, 'Invalid hospitalId').optional().nullable(),
  bloodBankId: z.string().trim().regex(objectIdRegex, 'Invalid bloodBankId').optional().nullable(),
});

const loginSchema = z.object({
  phone: z.string().trim().regex(phoneRegex, 'Phone must be 10 to 15 digits'),
  password: z.string().min(1, 'Password is required').max(128),
});

const refreshSchema = z.object({
  refreshToken: z.string().trim().min(1, 'refreshToken is required'),
});

module.exports = {
  registerSchema,
  loginSchema,
  refreshSchema,
};
