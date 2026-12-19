'use client';

import { useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { cn } from '@/lib/utils';
import { parseYouTubeId, youTubeEmbedUrl } from '@/lib/youtube';

function Frame({ children }) {
  return <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-black">{children}</div>;
}

/** Plays one media entry inline: YouTube embed, uploaded video, or an external link. */
export function MediaItem({ media }) {
  if (media.kind === 'youtube') {
    const id = parseYouTubeId(media.url);
    if (!id) return null;
    return (
      <Frame>
        <iframe
          src={youTubeEmbedUrl(id)}
          title={media.title || 'Exercise demo'}
          className="absolute inset-0 size-full"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
          loading="lazy"
        />
      </Frame>
    );
  }
  if (media.kind === 'video') {
    return (
      <Frame>
        {/* playsInline keeps iOS from jumping to fullscreen mid-workout */}
        <video src={media.url} controls playsInline preload="metadata" loop className="absolute inset-0 size-full object-contain" />
      </Frame>
    );
  }
  return (
    <a
      href={media.url}
      target="_blank"
      rel="noopener noreferrer"
      className="flex h-11 items-center gap-2 rounded-lg border px-3 text-sm font-medium hover:bg-muted"
    >
      <ExternalLink className="size-4 shrink-0" aria-hidden />
      <span className="truncate">{media.title || media.url}</span>
    </a>
  );
}

/** Multiple demos: shows one at a time with simple tabs. */
export function MediaPlayer({ media = [] }) {
  const [index, setIndex] = useState(0);
  const playable = media.filter((m) => m.kind !== 'link');
  const links = media.filter((m) => m.kind === 'link');
  const current = playable[Math.min(index, playable.length - 1)];

  if (!media.length) return null;

  return (
    <div className="space-y-3">
      {current && <MediaItem key={current._id || current.url} media={current} />}
      {playable.length > 1 && (
        <div className="flex gap-2" role="tablist" aria-label="Demo videos">
          {playable.map((m, i) => (
            <button
              key={m._id || m.url}
              type="button"
              role="tab"
              aria-selected={i === index}
              onClick={() => setIndex(i)}
              className={cn(
                'h-9 rounded-full border px-3 text-xs font-medium',
                i === index ? 'border-primary bg-primary/10 text-primary' : 'hover:bg-muted',
              )}
            >
              {m.title || `Video ${i + 1}`}
            </button>
          ))}
        </div>
      )}
      {links.map((m) => (
        <MediaItem key={m._id || m.url} media={m} />
      ))}
    </div>
  );
}
