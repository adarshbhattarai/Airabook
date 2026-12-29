import React, { useMemo } from 'react';
import BookLibrary from '@/components/library/BookLibrary';
import MovieLibraryCard from '@/components/movies/MovieLibraryCard';
import { useBookMovieSummaries } from '@/hooks/useBookMovieSummaries';
import { useLibraryBooks } from '@/hooks/useLibraryBooks';
import { useLibraryTab } from '@/hooks/useLibraryTab';

const LIBRARY_PAGE_SIZE = 9;
const NO_BOOKS = [];

/** The landing grid: one page of books at a time, each of which plays its movie or offers the next step. */
export default function MovieLibrary({ ownedEmpty }) {
  const [scope, setScope] = useLibraryTab();
  const owned = useLibraryBooks({ scope: 'owned', pageSize: LIBRARY_PAGE_SIZE, movies: true });
  const shared = useLibraryBooks({ scope: 'shared', pageSize: LIBRARY_PAGE_SIZE });
  const lists = { owned, shared };
  // One call for the movies of the cards on the page being shown.
  const shownBooks = lists[scope]?.books || NO_BOOKS;
  const shownBookIds = useMemo(() => shownBooks.map((book) => book.bookId), [shownBooks]);
  const { summaries, loading } = useBookMovieSummaries(shownBookIds);
  return (
    <BookLibrary
      lists={lists}
      scope={scope}
      onScopeChange={setScope}
      pageSize={LIBRARY_PAGE_SIZE}
      publicKind="movie"
      ownedEmpty={ownedEmpty}
      gridClassName="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3"
      skeletonClassName="aspect-video"
      renderBook={(book) => <MovieLibraryCard book={book} summary={summaries[book.bookId]} summaryLoading={loading} />}
    />
  );
}
