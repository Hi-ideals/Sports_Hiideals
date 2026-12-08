import { z } from 'zod';
import { youtubeIdField } from '../broadcasts/broadcast.validation.js';

export const VIDEO_TYPES = ['full_replay', 'highlights', 'interview', 'other'];

export const linkVideoSchema = z.object({
  youtube_video_id: youtubeIdField('Video ID'),
  video_type: z.enum(VIDEO_TYPES).default('full_replay'),
});

export const videoParamsSchema = z.object({
  matchId: z.coerce.number().int().positive(),
  videoId: z.coerce.number().int().positive().optional(),
});

export const QUEUES = ['processing', 'blocked', 'failed', 'published', 'unmatched', 'ignored'];

export const queueListSchema = z.object({
  queue: z.enum(QUEUES).default('unmatched'),
  tournament_id: z.coerce.number().int().positive().optional(),
  search: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});

export const videoIdParamSchema = z.object({ id: z.coerce.number().int().positive() });

export const mapVideoSchema = z.object({
  match_id: z.coerce.number().int().positive(),
  video_type: z.enum(VIDEO_TYPES).optional(),
});

export const ignoreVideoSchema = z.object({ ignored: z.boolean().default(true) });
