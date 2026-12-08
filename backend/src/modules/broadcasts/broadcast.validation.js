import { z } from 'zod';
import { parseYoutubeId } from '../youtube/youtube.utils.js';

/** Accepts an 11-char YouTube ID or a YouTube/YouTube Studio URL and returns the ID. */
export const youtubeIdField = (label) =>
  z
    .string({ error: `${label} is required` })
    .trim()
    .min(1, `${label} is required`)
    .transform((v, ctx) => {
      const id = parseYoutubeId(v);
      if (!id) {
        ctx.addIssue({ code: 'custom', message: `${label} must be a YouTube ID (11 characters) or a YouTube link` });
        return z.NEVER;
      }
      return id;
    });

const optionalYoutubeId = (label) =>
  z.preprocess((v) => (v === '' || v === null ? undefined : v), youtubeIdField(label).optional());

export const linkBroadcastSchema = z.object({
  youtube_broadcast_id: youtubeIdField('Broadcast ID'),
  youtube_video_id: optionalYoutubeId('Video ID'),
  youtube_stream_id: z.preprocess((v) => (v === '' ? undefined : v), z.string().trim().max(64).optional()),
  make_primary: z.boolean().default(true),
});

export const broadcastParamsSchema = z.object({
  matchId: z.coerce.number().int().positive(),
  broadcastId: z.coerce.number().int().positive().optional(),
});
