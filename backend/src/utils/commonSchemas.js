import { z } from 'zod';

export const idParamSchema = z.object({
  id: z.coerce.number().int().positive('Invalid id'),
});

export const tournamentIdParamSchema = z.object({
  tournamentId: z.coerce.number().int().positive('Invalid tournament id'),
});

/** Empty string -> undefined, so optional text inputs from forms behave well. */
export const optionalText = (max) =>
  z.preprocess((v) => (v === '' ? null : v), z.string().trim().max(max).nullable().optional());

export const optionalUrl = z.preprocess(
  (v) => (v === '' ? null : v),
  z.string().trim().url('Must be a valid URL').max(500).nullable().optional(),
);

export const optionalDate = z.preprocess(
  (v) => (v === '' ? null : v),
  z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD').nullable().optional(),
);
