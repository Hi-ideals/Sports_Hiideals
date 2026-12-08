import { z } from 'zod';

const role = z.enum(['admin', 'operator']);

export const createUserSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  role: role.default('operator'),
});

export const updateUserSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    role: role.optional(),
    is_active: z.boolean().optional(),
    password: z.string().min(8, 'Password must be at least 8 characters').optional(),
  })
  .refine((v) => Object.keys(v).length > 0, { message: 'Nothing to update' });
