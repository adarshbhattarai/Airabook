import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useInfiniteQuery } from '@tanstack/react-query';
import { BookOpen, Loader2, Play } from 'lucide-react';
import { Button } from '@/components/ui/button';
import PublicationCover from '@/components/publish/PublicationCover';
import { listPublications } from '@/services/publicationsService';
import { publicationLength, publicationPath } from '@/lib/publications';

const filters = [
  { id: 'all', label: 'All' },
  { id: 'book', label: 'Books' },
  { id: 'movie', label: 'Movies' },
];

const usePublications = (kind, enabled = true) => useInfiniteQuery({
  queryKey: ['publications', kind],
  queryFn: ({ pageParam }) => listPublications({ kind, cursor: pageParam }),
  initialPageParam: null,
  getNextPageParam: (page) => page.nextCursor || undefined,
  enabled,
  staleTime: 60_000,
  refetchOnWindowFocus: false,
});

export function PublicationCard({ item }) {
  const movie = item.kind === 'movie';
  const Icon = movie ? Play : BookOpen;
  return (
    <Link
      to={publicationPath(item.id)}
      data-testid={`publication-card-${item.id}`}
      className="group block min-w-0 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4"
    >
      <div className="relative">
        <PublicationCover title={item.title} coverUrl={item.coverUrl} className="aspect-[4/3] rounded-xl transition-shadow group-hover:shadow-appCard" />
        <span className="absolute left-2.5 top-2.5 inline-flex items-center gap-1.5 rounded-control bg-black/75 px-2.5 py-1 text-xs font-semibold text-white">
          <Icon aria-hidden="true" className="h-3 w-3" fill={movie ? 'currentColor' : 'none'} />
          {movie ? 'Movie' : 'Book'}
        </span>
      </div>
      <h3 className="mt-3 truncate text-[17px] font-semibold text-foreground group-hover:underline" title={item.title}>{item.title}</h3>
      <p className="mt-0.5 truncate text-sm text-muted-foreground">{item.authorName} · {publicationLength(item.kind, item.partCount)}</p>
    </Link>
  );
}

/**
 * Published books and movies under the dashboard composer. Shows nothing until something has been
 * published, so an empty feed never takes attention from the chat.
 */
export default function PublishedFeed() {
  const [kind, setKind] = useState('all');
  const everything = usePublications('all');
  const filtered = usePublications(kind);
  const items = filtered.data?.pages.flatMap((page) => page.items) || [];

  if (!everything.data?.pages[0]?.items.length) return null;

  return (
    <section aria-labelledby="published-heading" data-testid="published-feed" className="mx-auto w-full max-w-6xl px-4 pb-16 sm:px-8">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div>
          <h2 id="published-heading" className="text-xl font-semibold tracking-tight text-foreground">Made with Airabook</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">Books and movies people have published.</p>
        </div>
        <div role="group" aria-label="Show" className="flex gap-1">
          {filters.map((filter) => (
            <Button
              key={filter.id}
              type="button"
              size="sm"
              variant={kind === filter.id ? 'secondary' : 'ghost'}
              aria-pressed={kind === filter.id}
              data-testid={`published-filter-${filter.id}`}
              onClick={() => setKind(filter.id)}
            >
              {filter.label}
            </Button>
          ))}
        </div>
      </div>

      {filtered.isPending ? (
        <p role="status" className="flex items-center gap-2 py-10 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Loading…</p>
      ) : filtered.isError && !items.length ? (
        <div className="py-10 text-sm text-muted-foreground">
          <p>These couldn't be loaded.</p>
          <Button type="button" size="sm" variant="outline" className="mt-3" onClick={() => filtered.refetch()}>Try again</Button>
        </div>
      ) : items.length ? (
        <div className="grid grid-cols-1 gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => <PublicationCard key={item.id} item={item} />)}
        </div>
      ) : (
        <p className="py-10 text-sm text-muted-foreground">No {kind === 'movie' ? 'movies' : 'books'} have been published yet.</p>
      )}

      {filtered.hasNextPage && (
        <div className="mt-10 flex justify-center">
          <Button type="button" variant="outline" data-testid="published-more" disabled={filtered.isFetchingNextPage} onClick={() => filtered.fetchNextPage()}>
            {filtered.isFetchingNextPage ? 'Loading…' : 'Show more'}
          </Button>
        </div>
      )}
    </section>
  );
}
