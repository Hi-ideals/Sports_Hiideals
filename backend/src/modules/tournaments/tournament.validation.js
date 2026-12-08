import { z } from 'zod';
import { optionalText, optionalDate } from '../../utils/commonSchemas.js';

const status = z.enum(['draft', 'upcoming', 'ongoing', 'completed', 'archived']);

const fields = {
  name: z.string().trim().min(3).max(160),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug may contain lowercase letters, digits and hyphens')
    .max(180)
    .optional(),
  season: optionalText(40),
  code_prefix: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{2,20}$/, 'Code prefix must be 2-20 letters/digits, e.g. BT2026'),
  description: optionalText(5000),
  venue: optionalText(160),
  start_date: optionalDate,
  end_date: optionalDate,
  youtube_channel_id: optionalText(64),
  youtube_playlist_id: optionalText(64),
  status: status.optional(),
};

const datesInOrder = (v) => !v.start_date || !v.end_date || v.end_date >= v.start_date;
const dateMessage = { message: 'End date must be on or after start date', path: ['end_date'] };

export const createTournamentSchema = z.object(fields).refine(datesInOrder, dateMessage);

export const updateTournamentSchema = z
  .object(fields)
  .partial()
  .refine(datesInOrder, dateMessage)
  .refine((v) => Object.keys(v).length > 0, { message: 'Nothing to update' });

export const listTournamentSchema = z.object({
  status: status.optional(),
  search: z.string().trim().max(100).optional(),
});
