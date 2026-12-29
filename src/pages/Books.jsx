import React, { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { BookOpen, Plus } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { Button } from '@/components/ui/button';
import BookCard from '@/components/books/BookCard';
import BookLibrary from '@/components/library/BookLibrary';
import FactStrip from '@/components/app/FactStrip';
import { EmptyState } from '@/components/app/PageStates';
import PageTitle, { PageContent } from '@/components/app/PageTitle';
import AppLoader from '@/components/app/AppLoader';
import { useBookMovieSummaries } from '@/hooks/useBookMovieSummaries';
import { useLibraryBooks } from '@/hooks/useLibraryBooks';
import { useLibraryTab } from '@/hooks/useLibraryTab';

const PAGE_SIZE = 8;
const NO_BOOKS = [];

const Books = () => {
  const { appUser, appLoading } = useAuth();
  const navigate = useNavigate();
  const [scope, setScope] = useLibraryTab();
  const owned = useLibraryBooks({ scope: 'owned', pageSize: PAGE_SIZE });
  const shared = useLibraryBooks({ scope: 'shared', pageSize: PAGE_SIZE });
  const lists = { owned, shared };

  // One call for the movie status of the cards on the page being shown.
  const shownBooks = lists[scope]?.books || NO_BOOKS;
  const shownBookIds = useMemo(() => shownBooks.map((book) => book.bookId), [shownBooks]);
  const { summaries: movieSummaries, loading: movieSummariesLoading } = useBookMovieSummaries(shownBookIds);

  const hasBooks = (appUser?.accessibleBookIds || []).length > 0;

  if (appLoading || !appUser) {
    return <AppLoader />;
  }

  const isPublic = scope === 'public';
  const counted = owned.total !== null && shared.total !== null;

  return (
    <PageContent>
      <PageTitle
        title={isPublic ? 'Public books' : 'Your books'}
        description={isPublic ? 'Books people have published.' : 'Manage your library and continue writing where you left off.'}
        actions={<Button onClick={() => navigate('/create-book')} className="gap-1.5"><Plus aria-hidden="true" className="h-4 w-4" />Create new book</Button>}
      />

      {!isPublic && <FactStrip
        className="mb-7"
        facts={[
          {
            label: 'Books',
            value: counted ? owned.total + shared.total : '–',
            detail: counted ? `${owned.total} owned · ${shared.total} co-authored` : 'Counting your books',
          },
          { label: 'Current plan', value: appUser.billing?.planLabel || 'Free Explorer', detail: 'Book access active' },
        ]}
      />}

      <BookLibrary
        lists={lists}
        scope={scope}
        onScopeChange={setScope}
        pageSize={PAGE_SIZE}
        publicKind="book"
        ownedEmpty={!hasBooks && (
          <EmptyState data-testid="books-empty-state" icon={BookOpen} title="You have not created any books yet.">
            <Button onClick={() => navigate('/create-book')}>Create your first book</Button>
          </EmptyState>
        )}
        gridClassName="grid grid-cols-2 gap-x-5 gap-y-7 sm:grid-cols-[repeat(auto-fill,minmax(184px,1fr))]"
        skeletonClassName="aspect-[3/4] rounded-[6px]"
        renderBook={(book) => (
          <BookCard
            book={book}
            movieSummary={movieSummaries[book.bookId]}
            movieSummaryLoading={movieSummariesLoading}
          />
        )}
      />
    </PageContent>
  );
};

export default Books;
