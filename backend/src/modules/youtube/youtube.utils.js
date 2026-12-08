/** Pure helpers for YouTube IDs, titles and API resource mapping. */

const ID_RE = /^[A-Za-z0-9_-]{11}$/;

/**
 * Accept a bare 11-character video/broadcast ID or any common YouTube URL
 * (watch?v=, youtu.be/, /live/, /embed/, /shorts/, studio.youtube.com/video/<id>/...).
 * Returns the ID, or null when nothing valid is found.
 */
export const parseYoutubeId = (input) => {
  if (!input) return null;
  const value = String(input).trim();
  if (ID_RE.test(value)) return value;

  let url;
  try {
    url = new URL(value.startsWith('http') ? value : `https://${value}`);
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^www\.|^m\./, '');
  const parts = url.pathname.split('/').filter(Boolean);
  let candidate = null;

  if (host === 'youtu.be') candidate = parts[0];
  else if (host.endsWith('youtube.com') || host === 'youtube-nocookie.com') {
    if (url.searchParams.get('v')) candidate = url.searchParams.get('v');
    else if (['live', 'embed', 'shorts', 'v', 'video'].includes(parts[0])) candidate = parts[1];
  }
  return candidate && ID_RE.test(candidate) ? candidate : null;
};

/** Find a match code such as [BT2026-M01] (brackets optional) in a title. */
export const extractMatchCode = (title) => {
  if (!title) return null;
  const m = String(title).match(/\[?\b([A-Z0-9]{2,20}-M\d{2,4})\b\]?/i);
  return m ? m[1].toUpperCase() : null;
};

/** ISO-8601 duration (PT1H2M3S) -> seconds. Returns null for live/unknown (P0D). */
export const parseIsoDuration = (iso) => {
  if (!iso) return null;
  const m = iso.match(/^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/);
  if (!m) return null;
  const [, d = 0, h = 0, min = 0, s = 0] = m.map((x) => Number(x || 0));
  const total = d * 86400 + h * 3600 + min * 60 + s;
  return total || null;
};

export const bestThumbnail = (thumbnails = {}) =>
  (thumbnails.maxres || thumbnails.standard || thumbnails.high || thumbnails.medium || thumbnails.default)?.url ?? null;

/** liveBroadcast resource -> flat object used by the app. */
export const mapBroadcast = (b) => ({
  youtube_broadcast_id: b.id,
  // For YouTube the broadcast ID is also the watch/video ID. Phase 4 reconciles the final video resource.
  youtube_video_id: b.id,
  youtube_stream_id: b.contentDetails?.boundStreamId ?? null,
  title: b.snippet?.title ?? null,
  thumbnail_url: bestThumbnail(b.snippet?.thumbnails),
  broadcast_status: b.status?.lifeCycleStatus ?? null,
  privacy_status: b.status?.privacyStatus ?? null,
  scheduled_start: b.snippet?.scheduledStartTime ?? null,
  actual_start: b.snippet?.actualStartTime ?? null,
  actual_end: b.snippet?.actualEndTime ?? null,
  match_code_in_title: extractMatchCode(b.snippet?.title),
});

/** video resource -> columns of match_videos. */
export const mapVideo = (v) => ({
  youtube_video_id: v.id,
  title: v.snippet?.title ?? null,
  description: v.snippet?.description ?? null,
  thumbnail_url: bestThumbnail(v.snippet?.thumbnails),
  duration_seconds: parseIsoDuration(v.contentDetails?.duration),
  privacy_status: v.status?.privacyStatus ?? null,
  embeddable: v.status?.embeddable ?? null,
  upload_status: v.status?.uploadStatus ?? null,
  processing_status: v.processingDetails?.processingStatus ?? null,
  live_broadcast_content: v.snippet?.liveBroadcastContent ?? null,
  channel_id: v.snippet?.channelId ?? null,
  youtube_published_at: v.snippet?.publishedAt ?? null,
  // A past (or current) live stream has liveStreamingDetails.
  was_live_stream: Boolean(v.liveStreamingDetails?.actualStartTime || v.liveStreamingDetails?.scheduledStartTime),
  match_code_in_title: extractMatchCode(v.snippet?.title),
});

/** Guess the video type for a discovered upload. */
export const inferVideoType = ({ title = '', was_live_stream: wasLive }) => {
  if (wasLive) return 'full_replay';
  if (/highlight/i.test(title)) return 'highlights';
  if (/interview|press\s*conference|post[-\s]?match/i.test(title)) return 'interview';
  return 'other';
};
