import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Globe, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, dialogCardClass } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/components/ui/use-toast';
import { useAuth } from '@/context/AuthContext';
import PublicationCover from '@/components/publish/PublicationCover';
import { getPublishOptions, publishToDashboard, unpublishFromDashboard } from '@/services/publicationsService';
import { defaultKind, publicationPath } from '@/lib/publications';
import { LIBRARY_BOOKS_KEY } from '@/lib/queryKeys';

const MAX_DESCRIPTION = 280;
const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

const summary = (kind, option) => {
  if (kind === 'movie') {
    return option.parts ? `${plural(option.parts, 'finished clip')}, played in order` : 'No finished clips yet';
  }
  return option.parts ? `${plural(option.parts, 'page')} in ${plural(option.chapters, 'chapter')}` : 'No pages with content yet';
};

/** Publishes a book, or its movie, to the public tab of Books or Movies. `onChanged` runs after publishing or unpublishing. */
export default function PublishDialog({ bookId, open, onOpenChange, onChanged }) {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [kind, setKind] = useState(null);
  const [descriptions, setDescriptions] = useState({});

  const optionsKey = ['publish-options', user?.uid, bookId];
  const options = useQuery({
    queryKey: optionsKey,
    queryFn: () => getPublishOptions({ bookId }),
    enabled: open && Boolean(bookId && user?.uid),
    // Pages and clips change between openings, so always look again.
    staleTime: 0,
    gcTime: 0,
  });

  useEffect(() => {
    if (open) {
      setKind(null);
      setDescriptions({});
    }
  }, [open, bookId]);

  const chosen = kind || defaultKind(options.data);
  const option = options.data?.[chosen];
  const live = option?.published;
  const description = descriptions[chosen] ?? live?.description ?? '';

  const afterChange = () => {
    queryClient.invalidateQueries({ queryKey: ['publications'] });
    queryClient.invalidateQueries({ queryKey: ['publication'] });
    queryClient.invalidateQueries({ queryKey: [LIBRARY_BOOKS_KEY] });
    onChanged?.();
  };

  const publish = useMutation({
    mutationFn: () => publishToDashboard({ bookId, kind: chosen, description }),
    onSuccess: ({ id }) => {
      afterChange();
      onOpenChange(false);
      toast({
        title: live ? 'Published copy updated' : `Your ${chosen} is published`,
        description: <Link to={publicationPath(id)} className="underline">Open the public page</Link>,
      });
    },
  });
  const unpublish = useMutation({
    mutationFn: () => unpublishFromDashboard({ bookId, kind: chosen }),
    onSuccess: () => {
      afterChange();
      onOpenChange(false);
      toast({ title: `Your ${chosen} is private again`, description: 'It is off the public list and its link no longer works.' });
    },
  });
  const busy = publish.isPending || unpublish.isPending;
  const error = publish.error || unpublish.error;

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!busy) onOpenChange(next); }}>
      <DialogContent data-testid="publish-dialog" className={`${dialogCardClass} max-w-lg`}>
        <DialogHeader>
          <DialogTitle>Publish</DialogTitle>
          <DialogDescription>
            People will find it under Public {chosen === 'movie' ? 'movies' : 'books'}, and anyone with the link can open it.
          </DialogDescription>
        </DialogHeader>

        {options.isPending ? (
          <p role="status" className="flex items-center gap-2 py-12 text-control text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />Checking what is ready…
          </p>
        ) : options.isError ? (
          <div className="py-8 text-control" role="alert">
            <p>{options.error?.message || 'This book could not be checked.'}</p>
            <Button type="button" size="sm" variant="outline" className="mt-3" onClick={() => options.refetch()}>Try again</Button>
          </div>
        ) : (
          <div className="mt-5 space-y-5">
            <div className="flex items-center gap-4">
              <PublicationCover title={options.data.title} coverUrl={options.data.coverUrl} size="thumbnail" className="h-[72px] w-24 shrink-0 rounded-control" />
              <div className="min-w-0">
                <p className="truncate text-control font-semibold">{options.data.title}</p>
                <p className="mt-0.5 truncate text-small text-muted-foreground">by {options.data.authorName}</p>
              </div>
            </div>

            <fieldset disabled={busy}>
              <legend className="mb-2 text-control font-medium">What to publish</legend>
              <div className="space-y-2">
                {['movie', 'book'].map((id) => {
                  const item = options.data[id];
                  const unavailable = !item.parts && !item.published;
                  return (
                    <label
                      key={id}
                      className={`flex items-start gap-3 rounded-card border px-3.5 py-3 ${chosen === id ? 'border-foreground bg-accent' : 'border-border'} ${unavailable ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}`}
                    >
                      <input
                        type="radio"
                        name="publish-kind"
                        value={id}
                        checked={chosen === id}
                        disabled={unavailable}
                        onChange={() => { setKind(id); publish.reset(); unpublish.reset(); }}
                        data-testid={`publish-kind-${id}`}
                        className="mt-0.5 h-4 w-4 shrink-0 accent-primary"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block text-control font-medium">{id === 'movie' ? 'Movie' : 'Book'}</span>
                        <span className="mt-0.5 block text-small text-muted-foreground">{summary(id, item)}</span>
                      </span>
                      {item.published && <span className="shrink-0 rounded-control border border-border bg-card px-2 py-0.5 text-tiny text-card-foreground" data-testid={`publish-live-${id}`}>Public</span>}
                    </label>
                  );
                })}
              </div>
            </fieldset>

            <div>
              <Label htmlFor="publish-description">Short description (optional)</Label>
              <Textarea
                id="publish-description"
                data-testid="publish-description"
                className="mt-1.5"
                maxLength={MAX_DESCRIPTION}
                value={description}
                disabled={busy}
                onChange={(event) => setDescriptions((current) => ({ ...current, [chosen]: event.target.value }))}
              />
            </div>

            <p className="text-small text-muted-foreground">
              This publishes a copy with your name on it. Later edits stay private until you update it. Co-authors, notes and
              source files are never shown.
            </p>
            {error && <p role="alert" className="text-control text-destructive">{error.message}</p>}

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-4">
              {live ? (
                <>
                  <Button type="button" variant="ghost" className="mr-auto" data-testid="publish-remove" disabled={busy} onClick={() => unpublish.mutate()}>
                    {unpublish.isPending ? 'Making private…' : 'Make private'}
                  </Button>
                  <Button asChild variant="outline"><Link to={publicationPath(live.id)}>View</Link></Button>
                </>
              ) : (
                <Button type="button" variant="outline" data-testid="publish-cancel" disabled={busy} onClick={() => onOpenChange(false)}>Cancel</Button>
              )}
              <Button type="button" variant="appPrimary" data-testid="publish-confirm" disabled={busy || !option?.parts} onClick={() => publish.mutate()}>
                {publish.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Globe aria-hidden="true" className="mr-2 h-4 w-4" />}
                {publish.isPending ? 'Publishing…' : live ? 'Update' : 'Publish'}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
