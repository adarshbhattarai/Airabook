import React, { useRef } from 'react';
import { ChevronLeft, ChevronRight, Clapperboard, PlayCircle } from 'lucide-react';
import MovieNotice from '@/components/movies/MovieNotice';
import MovieStatusPill from '@/components/movies/MovieStatusPill';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { clipStatus, directClipTitles, isDirectClip } from '@/lib/movieClips';

const clipStage = (job) => {
  if (job?.previewUrl) return 'Rendered preview';
  if (isDirectClip(job)) return directClipTitles[job.status];
  return job ? 'Clip draft' : 'Awaiting draft';
};

/** Every page of the book with the state of its clip, in book order: a list beside the preview, a row on small screens. */
export default function ClipStrip({ workspace }) {
  const listRef = useRef(null);
  const { editing, pages, jobByPageId, selectedPageId, loadingJobs, loadingStructure, structureError, handleSelectPage } = workspace;

  // The list only overflows one way, so moving it both ways scrolls the right one.
  const scrollList = (direction) => {
    const node = listRef.current;
    if (!node) return;
    node.scrollBy({
      left: direction * Math.max(280, Math.floor(node.clientWidth * 0.72)),
      top: direction * Math.max(200, Math.floor(node.clientHeight * 0.72)),
      behavior: 'smooth',
    });
  };

  return (
    <section className="min-w-0 rounded-card border border-border bg-card" data-testid="movies-page-strip" aria-busy={loadingJobs || loadingStructure}>
      <div className="flex items-center justify-between gap-3 border-b border-border py-1.5 pl-4 pr-2">
        <h2 className="text-body font-medium text-foreground">Clip sequence</h2>
        <div className="flex items-center">
          <Button variant="ghost" size="icon" onClick={() => scrollList(-1)} aria-label="Scroll clips back" data-testid="movies-pages-left" className="text-muted-foreground">
            <ChevronLeft aria-hidden="true" className="h-4 w-4 lg:rotate-90" />
          </Button>
          <Button variant="ghost" size="icon" onClick={() => scrollList(1)} aria-label="Scroll clips forward" data-testid="movies-pages-right" className="text-muted-foreground">
            <ChevronRight aria-hidden="true" className="h-4 w-4 lg:rotate-90" />
          </Button>
        </div>
      </div>
      {structureError && <MovieNotice role="alert" className="m-3">{structureError}</MovieNotice>}
      <div ref={listRef} className="flex gap-2 overflow-x-auto p-2 lg:max-h-[440px] lg:flex-col lg:gap-1 lg:overflow-y-auto lg:overflow-x-hidden">
        {pages.map((page, pageIndex) => {
          const pageJob = jobByPageId.get(page.id);
          const active = editing && page.id === selectedPageId;
          return (
            <button
              key={`${page.chapter.id}-${page.id}`}
              type="button"
              aria-label={`Edit clip ${pageIndex + 1}, ${page.title}`}
              aria-pressed={active}
              onClick={() => handleSelectPage(page.chapter.id, page.id)}
              className={cn(
                'w-44 shrink-0 rounded-control p-2 text-left transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
                'lg:flex lg:w-full lg:items-start lg:gap-3',
                active && 'bg-selected hover:bg-selected',
              )}
            >
              <span className="relative mb-2 flex aspect-video items-center justify-center overflow-hidden rounded-control border border-border bg-muted text-muted-foreground lg:mb-0 lg:w-24 lg:shrink-0">
                {pageJob?.previewUrl ? <PlayCircle aria-hidden="true" className="h-5 w-5" /> : <Clapperboard aria-hidden="true" className="h-5 w-5" />}
                <span className="absolute bottom-1 left-1 rounded bg-black/70 px-1 text-tiny !text-white">{String(pageIndex + 1).padStart(2, '0')}</span>
              </span>
              <span className="block min-w-0 lg:flex-1">
                <span className="block truncate text-control font-medium text-foreground">{page.title || `Page ${pageIndex + 1}`}</span>
                <span className="block truncate text-tiny text-muted-foreground">{page.chapter.title}</span>
                {pageJob
                  ? <MovieStatusPill status={clipStatus(pageJob.status)} title={clipStage(pageJob)} className="mt-0.5 text-tiny" />
                  : <span className="mt-0.5 block text-tiny text-muted-foreground">{clipStage(pageJob)}</span>}
              </span>
            </button>
          );
        })}
        {pages.length === 0 && loadingStructure && [0, 1, 2].map((row) => (
          <div key={row} aria-hidden="true" className="h-[70px] w-44 shrink-0 animate-pulse rounded-control bg-muted motion-reduce:animate-none lg:w-full" />
        ))}
        {pages.length === 0 && !loadingStructure && (
          <p className="min-w-full px-4 py-8 text-center text-control text-muted-foreground">No saved pages were found for this book.</p>
        )}
      </div>
    </section>
  );
}
