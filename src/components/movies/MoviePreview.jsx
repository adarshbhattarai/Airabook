import React, { useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Clapperboard, Film, Loader2, PencilLine, Play } from 'lucide-react';

export default function MoviePreview({ pages, jobsByPage, cover, loading, onEdit }) {
  const clips = pages.filter(page => jobsByPage.get(page.id)?.previewUrl);
  const [playRequested, setPlayRequested] = useState(false);
  const [currentId, setCurrentId] = useState('');
  const [failedUrl, setFailedUrl] = useState('');
  const [attempt, setAttempt] = useState(0);
  const continuePlaying = useRef(false);
  const video = useRef(null);
  const index = Math.max(0, clips.findIndex(page => page.id === currentId));
  const current = clips[index];
  const url = jobsByPage.get(current?.id)?.previewUrl;

  const requestPlayback = () => {
    continuePlaying.current = true;
    setPlayRequested(true);
  };

  const move = (next, play) => {
    if (!clips[next]) return;
    continuePlaying.current = play;
    setFailedUrl('');
    setCurrentId(clips[next].id);
  };

  return (
    <div className="overflow-hidden rounded-card border border-border bg-[#14151c] text-white" data-testid="movies-sequence-player">
      <div className="relative isolate flex aspect-video max-h-[52vh] min-h-40 items-center justify-center bg-[#13131b]">
        {playRequested && url && failedUrl !== url ? (
          <video ref={video} key={`${current.id}-${attempt}`} src={url} controls playsInline preload="metadata"
            aria-label={`Movie preview, ${current.title}`} className="absolute inset-0 h-full w-full object-contain"
            onLoadedMetadata={event => {
              if (continuePlaying.current) {
                continuePlaying.current = false;
                event.currentTarget.play().catch(() => {});
              }
            }}
            onEnded={() => move(index + 1, true)} onError={() => setFailedUrl(url)} />
        ) : (
          <>
            {cover && <img src={cover} alt="" className="absolute inset-0 -z-10 h-full w-full object-cover opacity-25" />}
            <div className="absolute inset-0 -z-10 bg-gradient-to-tr from-black/70 via-transparent to-transparent" />
            <div className="p-6 text-center">
              {playRequested && url ? (
                <>
                  <p className="text-body font-medium !text-white">Clip could not play</p>
                  <button className="mt-2 underline" onClick={() => {
                    continuePlaying.current = true;
                    setAttempt(n => n + 1);
                    setFailedUrl('');
                  }}>Retry clip</button>
                </>
              ) : (url || loading) && !playRequested ? (
                <button type="button" onClick={requestPlayback} aria-label="Play movie"
                  className="inline-flex h-14 w-14 items-center justify-center rounded-full bg-[#fff] !text-[#14151c] transition hover:scale-105 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white">
                  <Play className="ml-1 h-7 w-7" fill="currentColor" />
                </button>
              ) : loading ? (
                <p role="status" className="flex items-center gap-2 text-control font-medium !text-white">
                  <Loader2 className="h-5 w-5 animate-spin" />Loading movie…
                </p>
              ) : (
                <>
                  <Clapperboard className="mx-auto mb-3 h-8 w-8 text-white/70" />
                  <p className="text-body font-medium !text-white">Your movie preview</p>
                  <p className="mt-1 text-control !text-white/70">{pages.length ? 'Render your first clip to watch it here.' : 'Add a page to your book to start a clip.'}</p>
                </>
              )}
            </div>
          </>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-3 border-t border-white/10 px-4 py-3">
        <Film className="h-4 w-4 text-white/70" />
        <div className="min-w-0 flex-1 basis-40" aria-live="polite">
          <p className="truncate text-control font-medium !text-white">{current?.title || 'Movie preview'}</p>
          <p className="text-small !text-white/70">{current ? `Clip ${index + 1} of ${clips.length} rendered · Book order` : 'Book order'}</p>
        </div>
        {current && <>
          <button aria-label="Previous rendered clip" disabled={!index} className="rounded-control p-2 hover:bg-white/10 disabled:opacity-30" onClick={() => move(index - 1, video.current?.paused === false)}><ChevronLeft size={18} /></button>
          <button aria-label="Next rendered clip" disabled={index === clips.length - 1} className="rounded-control p-2 hover:bg-white/10 disabled:opacity-30" onClick={() => move(index + 1, video.current?.paused === false)}><ChevronRight size={18} /></button>
          <button className="inline-flex items-center gap-2 rounded-control border border-white/25 px-3 py-2 text-small font-medium hover:bg-white/10" onClick={() => onEdit(current.chapterId, current.id)}><PencilLine size={14} />Edit this clip</button>
        </>}
      </div>
    </div>
  );
}
