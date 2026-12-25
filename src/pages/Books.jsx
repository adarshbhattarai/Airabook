import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { Button } from '@/components/ui/button';
import BookCard from '@/components/books/BookCard';
import BookLibrary from '@/components/library/BookLibrary';
import FactStrip from '@/components/app/FactStrip';
import PageTitle, { PageContent } from '@/components/app/PageTitle';
import AppLoader from '@/components/app/AppLoader';
import { useBookMovieSummaries } from '@/hooks/useBookMovieSummaries';
import { LIBRARY_BOOKS_KEY, useLibraryBooks } from '@/hooks/useLibraryBooks';

const PAGE_SIZE = 8;

const Books = () => {
  const { appUser, appLoading } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [scope, setScope] = useState('owned');
  const owned = useLibraryBooks({ scope: 'owned', pageSize: PAGE_SIZE });
  const shared = useLibraryBooks({ scope: 'shared', pageSize: PAGE_SIZE });
  const lists = { owned, shared };

  // One call for the movie status of the cards on the page being shown.
  const shownBooks = lists[scope].books;
  const shownBookIds = useMemo(() => shownBooks.map((book) => book.bookId), [shownBooks]);
  const { summaries: movieSummaries, loading: movieSummariesLoading } = useBookMovieSummaries(shownBookIds);

  // Redirect to create-book if user has no books
  const hasBooks = (appUser?.accessibleBookIds || []).length > 0;
  useEffect(() => {
    if (!appLoading && appUser && !hasBooks) {
      navigate('/create-book', { replace: true });
    }
  }, [appLoading, appUser, hasBooks, navigate]);

  if (appLoading || !appUser) {
    return <AppLoader />;
  }

  // If redirecting, don't render the empty state to avoid flash
  if (!hasBooks) {
    return (
      <div className="flex justify-center items-center min-h-[60vh]">
        <p className="text-control text-muted-foreground">Redirecting to create your first book...</p>
      </div>
    );
  }

  const counted = owned.total !== null && shared.total !== null;

  return (
    <PageContent>
      <PageTitle
        title="Your books"
        description="Manage your library and continue writing where you left off."
        actions={<Button onClick={() => navigate('/create-book')} className="gap-1.5"><Plus aria-hidden="true" className="h-4 w-4" />Create new book</Button>}
      />

      <FactStrip
        className="mb-7"
        facts={[
          {
            label: 'Books',
            value: counted ? owned.total + shared.total : '–',
            detail: counted ? `${owned.total} owned · ${shared.total} co-authored` : 'Counting your books',
          },
          { label: 'Current plan', value: appUser.billing?.planLabel || 'Free Explorer', detail: 'Book access active' },
        ]}
      />

      <BookLibrary
        lists={lists}
        scope={scope}
        onScopeChange={setScope}
        pageSize={PAGE_SIZE}
        gridClassName="grid grid-cols-2 gap-x-5 gap-y-7 sm:grid-cols-[repeat(auto-fill,minmax(184px,1fr))]"
        skeletonClassName="aspect-[3/4] rounded-[6px]"
        renderBook={(book) => (
          <BookCard
            book={book}
            onBookDeleted={() => queryClient.invalidateQueries({ queryKey: [LIBRARY_BOOKS_KEY] })}
            movieSummary={movieSummaries[book.bookId]}
            movieSummaryLoading={movieSummariesLoading}
          />
        )}
      />
    </PageContent>
  );
};

export default Books;
