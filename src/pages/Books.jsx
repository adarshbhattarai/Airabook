import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { BookOpen, PlusCircle, Sparkles } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { Button } from '@/components/ui/button';
import BookCard from '@/components/BookCard';
import BookLibrary from '@/components/library/BookLibrary';
import StatCard from '@/components/app/StatCard';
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
        <p className="text-sm text-app-gray-600">Redirecting to create your first book...</p>
      </div>
    );
  }

  const counted = owned.total !== null && shared.total !== null;

  return (
    <div className="px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <div className="max-w-6xl mx-auto space-y-8">
        <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-[28px] font-semibold text-app-gray-900 leading-tight">
              Your books
            </h1>
            <p className="mt-1 text-sm text-app-gray-600 leading-relaxed">
              Manage your library and continue writing where you left off.
            </p>
          </div>
          <div className="flex justify-start sm:justify-end">
            <Button
              onClick={() => navigate('/create-book')}
              variant="appPrimary"
              className="inline-flex items-center gap-2 text-sm"
            >
              <PlusCircle className="h-4 w-4" />
              Create new book
            </Button>
          </div>
        </header>

        <div className="grid gap-4 md:grid-cols-2">
          <StatCard
            label="Books"
            value={counted ? owned.total + shared.total : '–'}
            helper={counted ? `${owned.total} owned · ${shared.total} co-authored` : 'Counting your books'}
            icon={BookOpen}
          />
          <StatCard
            label="Current plan"
            value={appUser.billing?.planLabel || 'Free Explorer'}
            helper="Book access active"
            icon={Sparkles}
          />
        </div>

        <BookLibrary
          lists={lists}
          scope={scope}
          onScopeChange={setScope}
          pageSize={PAGE_SIZE}
          gridClassName="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4"
          skeletonClassName="aspect-[2/3]"
          renderBook={(book) => (
            <BookCard
              book={book}
              onBookDeleted={() => queryClient.invalidateQueries({ queryKey: [LIBRARY_BOOKS_KEY] })}
              movieSummary={movieSummaries[book.bookId]}
              movieSummaryLoading={movieSummariesLoading}
            />
          )}
        />
      </div>
    </div>
  );
};

export default Books;
