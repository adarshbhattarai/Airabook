import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  dialogCardClass,
} from '@/components/ui/dialog';
import { formatCredits, itemKind } from '@/lib/movies';
import { listBookPages } from '@/services/bookPagesService';
import { listClipPages } from '@/services/moviesService';

const Row = ({ title, hint, children }) => (
  <li className="flex flex-wrap items-center gap-3 py-2.5">
    <span className="min-w-0 flex-1 basis-48">
      <span className="block truncate text-control font-medium text-foreground">{title}</span>
      <span className="block truncate text-small text-muted-foreground">{hint}</span>
    </span>
    {children}
  </li>
);

const AddPageLists = ({ bookId, movie, formats, disabled, onAdd }) => {
  const clips = useQuery({
    queryKey: ['movie-clip-pages', bookId],
    queryFn: ({ signal }) => listClipPages(bookId, { signal }),
  });
  const pages = useQuery({ queryKey: ['movie-book-pages', bookId], queryFn: () => listBookPages(bookId) });
  const used = new Set(movie.items.map((item) => item.clipJobId).filter(Boolean));
  const finished = (clips.data || []).filter((clip) => !used.has(clip.clipJobId));
  const price = (credits) => (credits > 0 ? ` · ${formatCredits(credits)} cr` : '');

  return (
    <div className="mt-4 space-y-5">
      {(clips.isLoading || pages.isLoading) && <p role="status" className="text-control text-muted-foreground">Loading pages…</p>}
      {(clips.isError || pages.isError) && <p role="alert" className="text-control text-destructive [.theme-matrix_&]:!text-red-300">Some pages could not be loaded. Close this and try again.</p>}
      {finished.length > 0 && (
        <section>
          <h3 className="text-small font-medium text-muted-foreground">Finished clips, no extra cost</h3>
          <ul className="divide-y divide-border">
            {finished.map((clip) => (
              <Row key={clip.clipJobId} title={clip.title} hint={itemKind(clip.engine)}>
                <Button variant="outline" size="sm" className="h-8 text-small" disabled={disabled}
                  onClick={() => onAdd({ clipJobId: clip.clipJobId })} data-testid={`movie-add-clip-${clip.clipJobId}`}>
                  Add
                </Button>
              </Row>
            ))}
          </ul>
        </section>
      )}
      {pages.data?.length > 0 && (
        <section>
          <h3 className="text-small font-medium text-muted-foreground">Make a new clip from a page</h3>
          <ul className="divide-y divide-border">
            {pages.data.map((page) => (
              <Row key={page.id} title={page.title} hint={page.chapterTitle}>
                <Button variant="outline" size="sm" className="h-8 text-small" disabled={disabled}
                  onClick={() => onAdd({ kind: 'MANIM_CLIP', chapterId: page.chapterId, pageId: page.id })}
                  data-testid={`movie-add-animated-${page.id}`}>
                  Animated{price(formats?.creditsPerManimClip)}
                </Button>
                {formats?.veoAvailable && (
                  <Button variant="outline" size="sm" className="h-8 text-small" disabled={disabled}
                    onClick={() => onAdd({ kind: 'VEO_CLIP', chapterId: page.chapterId, pageId: page.id })}
                    data-testid={`movie-add-cinematic-${page.id}`}>
                    Cinematic{price(formats.creditsPerVeoClip)}
                  </Button>
                )}
              </Row>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
};

/** Adds a finished clip or a new one to the end of the video. A new clip asks for approval again. */
export default function AddPageDialog({ open, onOpenChange, error, ...lists }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-testid="movie-add-dialog"
        className={`${dialogCardClass} max-w-xl`}>
        <DialogHeader className="!text-left">
          <DialogTitle className="text-section">Add a page</DialogTitle>
          <DialogDescription className="text-control text-muted-foreground">
            It goes to the end of the video. You approve the price of a new clip before it is made.
          </DialogDescription>
        </DialogHeader>
        {error && <p role="alert" className="mt-3 text-control text-destructive [.theme-matrix_&]:!text-red-300">{error}</p>}
        {open && <AddPageLists {...lists} />}
      </DialogContent>
    </Dialog>
  );
}
