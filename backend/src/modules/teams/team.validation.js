import { z } from 'zod';
import { optionalUrl } from '../../utils/commonSchemas.js';

const fields = {
  name: z.string().trim().min(2).max(120),
  short_name: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{2,12}$/, 'Short name must be 2-12 letters/digits'),
  logo_url: optionalUrl,
};

export const createTeamSchema = z.object(fields);

export const updateTeamSchema = z
  .object(fields)
  .partial()
  .refine((v) => Object.keys(v).length > 0, { message: 'Nothing to update' });
