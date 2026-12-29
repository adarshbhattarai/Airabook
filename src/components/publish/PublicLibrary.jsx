import React from 'react';
import { Link } from 'react-router-dom';
import { useInfiniteQuery } from '@tanstack/react-query';
import { BookOpen, Film, Play } from 'lucide-react';
import { EmptyState, ErrorState } from '@/components/app/PageStates';
import BookCover from '@/components/books/BookCover';
import PublicationCover from '@/components/publish/PublicationCover';
import { Button } from '@/components/ui/button';
import { publicationLength, publicationPath } from '@/lib/publications';
import { cn } from '@/lib/utils';
import { listPublications } from '@/services/publicationsService';

const usePublications = (kind) => useInfiniteQuery({
  queryKey: ['publications', kind],
  queryFn: ({ pageParam }) => listPublications({ kind, cursor: pageParam }),
  initialPageParam: null,
  getNextPageParam: (page) => page.nextCursor || undefined,
  staleTime: 60_000,
  refetchOnWindowFocus: false,
});

function PublicationCard({ item }) {
  const movie = item.kind === 'movie';
  const Icon = movie ? Play : BookOpen;
  const badge = (
    <span className="absolute left-2.5 top-2.5 inline-flex items-center gap-1.5 rounded-control bg-black/70 px-2 py-0.5 text-tiny font-medium text-white backdrop-blur-sm">
      <Icon aria-hidden="true" className="h-3 w-3" fill={movie ? 'currentColor' : 'none'} />
      {movie ? 'Movie' : 'Book'}
    </span>
  );
  return (
    <Link
      to={publicationPath(item.id)}
      data-testid={`publication-card-${item.id}`}
      className="group block min-w-0 rounded-[6px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4 focus-visible:ring-offset-background"
    >
      {movie ? (
        <div className="relative">
          <PublicationCover title={item.title} coverUrl={item.coverUrl} className="aspect-video rounded-card border border-border" />
          {badge}
        </div>
      ) : (
        <div className="transition-transform duration-200 group-hover:-translate-y-[3px] motion-reduce:transform-none">
          <BookCover book={{ bookId: item.bookId, title: item.title, coverImage: item.coverUrl }}>{badge}</BookCover>
        </div>
      )}
      <h3 className={cn('truncate text-body font-medium text-foreground', movie ? 'mt-2.5' : 'mt-3')} title={item.title}>{item.title}</h3>
      <p className="min-h-5 truncate text-small text-muted-foreground">{item.authorName} · {publicationLength(item.kind, item.partCount)}</p>
    </Link>
  );
}

/** The books or movies (`kind`) that people have published, newest first. Mount it only when it is shown: it loads at once. */
export default function PublicLibrary({ kind, gridClassName, skeletonClassName }) {
  const list = usePublications(kind);
  const items = list.data?.pages.flatMap((page) => page.items) || [];

  if (list.isPending) {
    return (
      <div role="status" aria-label="Loading…" className={gridClassName} data-testid="published-loading">
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className={cn('animate-pulse rounded-card bg-muted motion-reduce:animate-none', skeletonClassName)} />
        ))}
      </div>
    );
  }
  if (list.isError && !items.length) {
    return <ErrorState data-testid="published-error" title="These couldn't be loaded." onRetry={() => list.refetch()} retryTestId="published-retry" />;
  }
  if (!items.length) {
    return <EmptyState data-testid="published-empty" icon={kind === 'movie' ? Film : BookOpen} title={`No ${kind}s have been published yet.`} />;
  }
  return (
    <div data-testid="published-library">
      <div className={gridClassName}>
        {items.map((item) => <PublicationCard key={item.id} item={item} />)}
      </div>
      {list.hasNextPage && (
        <div className="mt-10 flex justify-center">
          <Button type="button" variant="outline" data-testid="published-more" disabled={list.isFetchingNextPage} onClick={() => list.fetchNextPage()}>
            {list.isFetchingNextPage ? 'Loading…' : 'Show more'}
          </Button>
        </div>
      )}
    </div>
  );
}
