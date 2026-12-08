import { z } from 'zod';
import { optionalText } from '../../utils/commonSchemas.js';
import { MATCH_STATUSES, MATCH_STAGES, STATUS_GROUPS } from './match.constants.js';

const id = z.coerce.number().int().positive();
const dateTime = z.coerce.date({ error: 'Enter a valid date and time' });

const fixtureFields = {
  match_number: id.optional(),
  stage: z.enum(MATCH_STAGES).default('league'),
  team_a_id: id,
  team_b_id: id,
  scheduled_at: dateTime,
  venue: optionalText(160),
};

const differentTeams = (v) => !v.team_a_id || !v.team_b_id || v.team_a_id !== v.team_b_id;
const teamsMessage = { message: 'Team A and Team B must be different', path: ['team_b_id'] };

export const createMatchSchema = z
  .object({ tournament_id: id, ...fixtureFields })
  .refine(differentTeams, teamsMessage);

export const bulkCreateMatchSchema = z.object({
  tournament_id: id,
  fixtures: z
    .array(z.object(fixtureFields).refine(differentTeams, teamsMessage))
    .min(1, 'Add at least one fixture')
    .max(200),
});

export const updateMatchSchema = z
  .object({ ...fixtureFields, stage: z.enum(MATCH_STAGES).optional() })
  .partial()
  .refine(differentTeams, teamsMessage)
  .refine((v) => Object.keys(v).length > 0, { message: 'Nothing to update' });

export const updateStatusSchema = z.object({
  match_status: z.enum(MATCH_STATUSES),
  reason: optionalText(500),
});

export const listMatchSchema = z.object({
  tournament_id: id.optional(),
  status: z
    .string()
    .trim()
    .transform((s) => s.split(',').map((x) => x.trim().toUpperCase()).filter(Boolean))
    .pipe(z.array(z.enum(MATCH_STATUSES)))
    .optional(),
  group: z.enum(Object.keys(STATUS_GROUPS)).optional(),
  stage: z.enum(MATCH_STAGES).optional(),
  team_id: id.optional(),
  search: z.string().trim().max(100).optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  page: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().positive().max(200).optional(),
});

export const scorecardSchema = z.object({
  provider: optionalText(60),
  external_match_id: optionalText(120),
  scorecard_url: z.preprocess((v) => (v === '' ? null : v), z.string().trim().url('Must be a valid URL').max(500).nullable().optional()),
  result_text: optionalText(255),
});
