import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Clapperboard, Loader2, Play } from 'lucide-react';
import BookCardMenu from '@/components/books/BookCardMenu';
import BookCover from '@/components/books/BookCover';
import BookDeleteDialog from '@/components/books/BookDeleteDialog';
import { useDeleteBook } from '@/components/books/useDeleteBook';
import MovieWatchDialog from '@/components/movies/MovieWatchDialog';
import PublishDialog from '@/components/publish/PublishDialog';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/context/AuthContext';
import { bookMovieAction } from '@/lib/bookMovie';
import { editedLabel } from '@/lib/libraryBooks';
import { cn } from '@/lib/utils';

const badgeClass = 'inline-flex items-center gap-1.5 rounded-control bg-black/70 px-2 py-0.5 text-tiny font-medium text-white backdrop-blur-sm';

/** One book in the library. `book` comes from `useLibraryBooks`. */
const BookCard = ({ book, onBookDeleted, movieSummary, movieSummaryLoading = false }) => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { bookId, title } = book;
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  const [watching, setWatching] = useState(false);
  const { isDeleting, deleteBook } = useDeleteBook({ bookId, title, onDeleted: onBookDeleted });

  const movie = bookMovieAction(bookId, movieSummary);
  const MovieIcon = movie.state === 'ready' ? Play : Clapperboard;
  const openMovie = () => (movie.state === 'ready' ? setWatching(true) : navigate(movie.href));

  return (
    <>
      <article data-testid={`book-card-${bookId}`} className={cn('group relative flex h-full min-w-0 flex-col', isDeleting && 'pointer-events-none opacity-60')}>
        <Link
          to={`/book/${bookId}/view`}
          aria-label={`Open ${title}`}
          className="block rounded-[6px] transition-transform duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:-translate-y-[3px] group-hover:-translate-y-[3px] motion-reduce:transform-none"
        >
          <BookCover book={book}>
            {/* Movie badge top left, public badge top right */}
            <span className="absolute inset-x-2.5 top-2.5 flex flex-wrap items-start gap-1.5">
              {movie.badge && (
                <span data-testid={`book-card-movie-badge-${bookId}`} data-movie-state={movie.state} title={movie.detail} className={badgeClass}>
                  {movie.state === 'in-progress'
                    ? <Loader2 aria-hidden="true" className="h-3 w-3 animate-spin" />
                    : <span aria-hidden="true" className={cn('h-1.5 w-1.5 rounded-full', movie.state === 'ready' ? 'bg-emerald-400' : 'bg-amber-300')} />}
                  {movie.badge}
                </span>
              )}
              {book.published && <span data-testid={`book-card-public-badge-${bookId}`} className={cn(badgeClass, 'ml-auto')}>Public</span>}
            </span>
          </BookCover>
        </Link>

        <div className="mt-3 flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="truncate text-body font-medium text-foreground" title={title}>{title}</h3>
            <p className="min-h-5 text-small text-muted-foreground">{editedLabel(book.updatedAt)}</p>
          </div>
          <BookCardMenu
            bookId={bookId}
            isOwner={Boolean(user?.uid) && book.ownerId === user.uid}
            published={book.published}
            movieLabel={movie.actionLabel}
            movieIcon={MovieIcon}
            onView={() => navigate(`/book/${bookId}/view`)}
            onEdit={() => navigate(`/book/${bookId}`)}
            onMovie={openMovie}
            onPublish={() => setPublishOpen(true)}
            onDelete={() => setConfirmOpen(true)}
          />
        </div>

        {/* Movie: status line and the one action that fits it */}
        <div className="mt-auto space-y-2 pt-1" data-testid={`book-card-movie-${bookId}`}>
          <p className="min-h-5 truncate text-small text-muted-foreground" title={movie.detail}>
            {movieSummaryLoading ? 'Checking movie…' : movie.status}
          </p>
          <Button data-testid={`book-card-movie-action-${bookId}`} variant="outline" size="sm" onClick={openMovie} className="w-full gap-1.5">
            <MovieIcon aria-hidden="true" className="h-3.5 w-3.5" />
            {movie.actionLabel}
          </Button>
        </div>

        {movie.state === 'ready' && (
          <MovieWatchDialog bookId={bookId} bookTitle={title} movies={movie.movies} open={watching} onOpenChange={setWatching} />
        )}

        {isDeleting && (
          <div role="status" className="absolute inset-0 z-10 flex items-center justify-center gap-2 bg-background/80 text-control font-medium text-destructive">
            <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />Deleting...
          </div>
        )}
      </article>

      <PublishDialog bookId={bookId} open={publishOpen} onOpenChange={setPublishOpen} />
      <BookDeleteDialog
        bookId={bookId}
        title={title}
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        onConfirm={() => { setConfirmOpen(false); deleteBook(); }}
      />
    </>
  );
};

export default BookCard;
