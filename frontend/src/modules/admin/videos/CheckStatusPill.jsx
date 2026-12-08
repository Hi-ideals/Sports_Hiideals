import { CHECK_STATUS } from '../../../utils/youtube';

/** Replay readiness state of a video, plus "Published" when it is live on the match page. */
export default function CheckStatusPill({ video }) {
  if (video.is_published) {
    return (
      <span className="inline-flex items-center rounded-full bg-emerald-600 px-2 py-0.5 text-xs font-semibold text-white">Published</span>
    );
  }
  if (!video.match_id && video.check_status !== 'ignored') {
    return (
      <span className="inline-flex items-center rounded-full bg-violet-50 px-2 py-0.5 text-xs font-semibold text-violet-700 ring-1 ring-violet-200 ring-inset">
        Unmatched
      </span>
    );
  }
  const s = CHECK_STATUS[video.check_status] ?? CHECK_STATUS.pending;
  const label = video.check_status === 'ready' && video.auto_publish === false ? 'Unpublished by admin' : s.label;
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ring-inset ${s.className}`}>{label}</span>
  );
}
