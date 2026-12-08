/**
 * Replay publishing gate (FR-12, FR-15, acceptance criterion 7).
 * A video may be shown publicly only when every check passes.
 *
 * evaluateReadiness() also says WHY a video is not ready, so the worker knows
 * whether to retry soon (processing), slowly (blocked) or stop (failed).
 */
export const ALLOWED_PRIVACY = ['public', 'unlisted'];

const FAILED_UPLOAD = ['failed', 'rejected', 'deleted'];
const FAILED_PROCESSING = ['failed', 'terminated'];

/**
 * Returns { state, reasons } where state is:
 *   ready      every check passed
 *   processing YouTube is still working on it (retry with backoff)
 *   blocked    finished, but privacy/embedding forbid public display (recheck slowly)
 *   failed     permanent problem (stop retrying)
 *   unchecked  never read from YouTube
 */
export const evaluateReadiness = (v) => {
  if (!v.last_checked_at) return { state: 'unchecked', reasons: ['Not yet checked on YouTube'] };

  const failed = [];
  if (FAILED_UPLOAD.includes(v.upload_status)) failed.push(`Upload status is "${v.upload_status}"`);
  if (FAILED_PROCESSING.includes(v.processing_status)) failed.push(`Processing status is "${v.processing_status}"`);
  if (failed.length) return { state: 'failed', reasons: failed };

  const processing = [];
  if (v.live_broadcast_content && v.live_broadcast_content !== 'none') {
    processing.push(`Video is still ${v.live_broadcast_content} (broadcast not finished)`);
  }
  if (v.upload_status && v.upload_status !== 'processed') processing.push(`Upload status is "${v.upload_status}"`);
  if (v.processing_status && v.processing_status !== 'succeeded') processing.push(`Processing status is "${v.processing_status}"`);
  if (!v.duration_seconds) processing.push('Duration not available yet (archive still processing)');

  const blocked = [];
  if (!ALLOWED_PRIVACY.includes(v.privacy_status)) blocked.push(`Privacy is "${v.privacy_status ?? 'unknown'}" (must be public or unlisted)`);
  if (v.embeddable !== true) blocked.push('Embedding is disabled on YouTube');

  if (processing.length) return { state: 'processing', reasons: [...processing, ...blocked] };
  if (blocked.length) return { state: 'blocked', reasons: blocked };
  return { state: 'ready', reasons: [] };
};

/** Backwards-compatible yes/no view used by the admin API. */
export const evaluateEligibility = (v) => {
  const { state, reasons } = evaluateReadiness(v);
  return { eligible: state === 'ready', state, reasons };
};
