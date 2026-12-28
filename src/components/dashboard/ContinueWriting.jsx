import React from 'react';
import { Link } from 'react-router-dom';
import BookCover from '@/components/books/BookCover';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useRecentBooks } from '@/hooks/useRecentBooks';
import { bookPath } from '@/lib/bookPath';
import { editedLabel } from '@/lib/libraryBooks';

const BOOKS = 3;

/** The books edited last, under the empty composer. `bookCount` is how many books the user has. */
const ContinueWriting = ({ bookCount }) => {
  const { books, loading } = useRecentBooks({ count: BOOKS, enabled: bookCount > 0 });
  if (bookCount === 0 || (!loading && books.length === 0)) return null;

  return (
    <section aria-labelledby="continue-writing-heading" aria-busy={loading} data-testid="continue-writing" className="mt-7">
      <div className="mb-1 flex items-center justify-between gap-3">
        <h2 id="continue-writing-heading" className="text-control font-medium text-muted-foreground">Continue writing</h2>
        <Button asChild variant="ghost" size="sm" className="-mr-2.5 max-md:h-10"><Link to="/books">All books</Link></Button>
      </div>
      <ul className="grid gap-2.5 sm:grid-cols-3">
        {loading
          ? Array.from({ length: Math.min(BOOKS, bookCount) }, (_, index) => <li key={index}><Skeleton className="h-[70px] rounded-card" /></li>)
          : books.map((book) => (
            <li key={book.bookId} className="min-w-0">
              <Link
                to={bookPath(book.bookId)}
                data-testid={`continue-writing-${book.bookId}`}
                className="flex h-[70px] items-center gap-3 rounded-card border border-border bg-card px-3 transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <BookCover small book={book} className="w-[34px] shrink-0" />
                <span className="min-w-0">
                  <span className="block truncate text-control font-medium text-foreground" title={book.title}>{book.title}</span>
                  <span className="block truncate text-small text-muted-foreground">{editedLabel(book.updatedAt)}</span>
                </span>
              </Link>
            </li>
          ))}
      </ul>
    </section>
  );
};

export default ContinueWriting;
