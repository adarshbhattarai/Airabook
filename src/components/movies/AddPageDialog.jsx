import React, { useState } from 'react';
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
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { canEditParts, formatCredits, isIdeaMovie, itemKind } from '@/lib/movies';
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

const priceLabel = (credits) => (credits > 0 ? ` · ${formatCredits(credits)} cr` : '');

const DescribeForm = ({ formats, disabled, onAdd }) => {
  const [prompt, setPrompt] = useState('');
  const add = (kind) => onAdd({ kind, prompt: prompt.trim() });
  return (
    <div>
      <Label htmlFor="movie-add-prompt" className="text-small font-medium text-muted-foreground">What it shows</Label>
      <Textarea id="movie-add-prompt" value={prompt} maxLength={1000} onChange={(event) => setPrompt(event.target.value)}
        className="mt-1.5 min-h-[112px]" placeholder="For example: ripples spreading over a still lake at dawn" data-testid="movie-add-prompt" />
      <p className="mt-1.5 text-small text-muted-foreground">Airabook fits the clip to the parts before and after it.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button variant="outline" size="sm" disabled={disabled || !prompt.trim()} onClick={() => add('MANIM_CLIP')} data-testid="movie-add-described-animated">
          Animated{priceLabel(formats.creditsPerManimClip)}
        </Button>
        {formats.veoAvailable && (
          <Button variant="outline" size="sm" disabled={disabled || !prompt.trim()} onClick={() => add('VEO_CLIP')} data-testid="movie-add-described-cinematic">
            Cinematic{priceLabel(formats.creditsPerVeoClip)}
          </Button>
        )}
      </div>
    </div>
  );
};

const CardForm = ({ disabled, onAdd }) => {
  const [title, setTitle] = useState('');
  return (
    <form className="flex items-end gap-2" onSubmit={(event) => {
      event.preventDefault();
      onAdd({ kind: 'TITLE', title: title.trim() });
    }}>
      <div className="min-w-0 flex-1">
        <Label htmlFor="movie-add-title" className="text-small font-medium text-muted-foreground">Text on the card</Label>
        <Input id="movie-add-title" value={title} maxLength={120} onChange={(event) => setTitle(event.target.value)} className="mt-1.5" data-testid="movie-add-title" />
      </div>
      <Button type="submit" variant="outline" disabled={disabled || !title.trim()} data-testid="movie-add-title-save">Add</Button>
    </form>
  );
};

/** Every way to add a part, and where it goes. */
const AddPart = ({ afterItemId, onAdd, ...lists }) => {
  const { items } = lists.movie;
  const fromBook = !isIdeaMovie(lists.movie);
  const [after, setAfter] = useState(afterItemId ?? items.at(-1)?.itemId ?? '');
  const add = (part) => onAdd(part, after);
  return (
    <div className="mt-4">
      <Label htmlFor="movie-add-place" className="text-small font-medium text-muted-foreground">Where it goes</Label>
      <NativeSelect id="movie-add-place" className="mt-1.5 w-full" value={after} onChange={(event) => setAfter(event.target.value)} data-testid="movie-add-place">
        <option value="">At the start</option>
        {items.map((item, index) => <option key={item.itemId} value={item.itemId}>After {index + 1}. {item.title}</option>)}
      </NativeSelect>
      <Tabs defaultValue={fromBook ? 'pages' : 'describe'} className="mt-4">
        <TabsList aria-label="What to add">
          {fromBook && <TabsTrigger value="pages">From a page</TabsTrigger>}
          <TabsTrigger value="describe" data-testid="movie-add-tab-describe">Describe it</TabsTrigger>
          <TabsTrigger value="card" data-testid="movie-add-tab-card">Text card</TabsTrigger>
        </TabsList>
        {fromBook && <TabsContent value="pages" className="pt-0"><AddPageLists {...lists} onAdd={add} /></TabsContent>}
        <TabsContent value="describe"><DescribeForm formats={lists.formats} disabled={lists.disabled} onAdd={add} /></TabsContent>
        <TabsContent value="card"><CardForm disabled={lists.disabled} onAdd={add} /></TabsContent>
      </Tabs>
    </div>
  );
};

const AddPageLists = ({ bookId, movie, formats, disabled, onAdd }) => {
  const clips = useQuery({
    queryKey: ['movie-clip-pages', bookId],
    queryFn: ({ signal }) => listClipPages(bookId, { signal }),
  });
  const pages = useQuery({ queryKey: ['movie-book-pages', bookId], queryFn: () => listBookPages(bookId) });
  const used = new Set(movie.items.map((item) => item.clipJobId).filter(Boolean));
  const finished = (clips.data || []).filter((clip) => !used.has(clip.clipJobId));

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
                  Animated{priceLabel(formats?.creditsPerManimClip)}
                </Button>
                {formats?.veoAvailable && (
                  <Button variant="outline" size="sm" className="h-8 text-small" disabled={disabled}
                    onClick={() => onAdd({ kind: 'VEO_CLIP', chapterId: page.chapterId, pageId: page.id })}
                    data-testid={`movie-add-cinematic-${page.id}`}>
                    Cinematic{priceLabel(formats.creditsPerVeoClip)}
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

/** Adds a finished clip, a new one or a text card. A new clip asks for approval again. An older server only adds at the end. */
export default function AddPageDialog({ open, onOpenChange, error, afterItemId, ...lists }) {
  const anywhere = canEditParts(lists.formats);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-testid="movie-add-dialog"
        className={`${dialogCardClass} max-w-xl`}>
        <DialogHeader className="!text-left">
          <DialogTitle className="text-section">{anywhere ? 'Add a part' : 'Add a page'}</DialogTitle>
          <DialogDescription className="text-control text-muted-foreground">
            {!anywhere && 'It goes to the end of the video. '}You approve the price of a new clip before it is made.
          </DialogDescription>
        </DialogHeader>
        {error && <p role="alert" className="mt-3 text-control text-destructive [.theme-matrix_&]:!text-red-300">{error}</p>}
        {open && (anywhere ? <AddPart afterItemId={afterItemId} {...lists} /> : <AddPageLists {...lists} />)}
      </DialogContent>
    </Dialog>
  );
}
