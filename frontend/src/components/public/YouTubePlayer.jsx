import { ExternalLink } from 'lucide-react';

/**
 * Responsive 16:9 YouTube embed (https://www.youtube.com/embed/VIDEO_ID) in a glowing frame.
 * Video is streamed by YouTube directly; our server never proxies it.
 * Live streams autoplay muted (browsers block autoplay with sound).
 */
export default function YouTubePlayer({ player, title }) {
  const params = new URLSearchParams({ rel: '0', playsinline: '1', modestbranding: '1' });
  if (player.mode === 'live') {
    params.set('autoplay', '1');
    params.set('mute', '1');
  }
  const live = player.mode === 'live';

  return (
    <div>
      <div
        className={`rounded-2xl p-[2px] ${
          live
            ? 'animate-gradient bg-live-gradient bg-[length:200%_200%] shadow-[0_20px_80px_-20px_rgb(255_31_75/0.7)]'
            : 'bg-aurora shadow-[0_20px_80px_-20px_rgb(139_61_255/0.7)]'
        }`}
      >
        <div className="relative aspect-video w-full overflow-hidden rounded-[14px] bg-black">
          <iframe
            key={player.youtube_video_id}
            src={`${player.embed_url}?${params}`}
            title={title}
            className="absolute inset-0 size-full"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            referrerPolicy="strict-origin-when-cross-origin"
            allowFullScreen
          />
        </div>
      </div>
      <a
        href={player.watch_url}
        target="_blank"
        rel="noreferrer"
        className="mt-3 inline-flex items-center gap-1.5 text-xs text-slate-400 transition hover:text-white"
      >
        <ExternalLink className="size-3.5" /> Player not loading? Watch on YouTube
      </a>
    </div>
  );
}
