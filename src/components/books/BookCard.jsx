import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Clapperboard, Loader2, Play } from 'lucide-react';
import BookCardMenu from '@/components/books/BookCardMenu';
import BookCoverPanel from '@/components/books/BookCoverPanel';
import BookDeleteDialog from '@/components/books/BookDeleteDialog';
import MovieWatchDialog from '@/components/movies/MovieWatchDialog';
import PublishDialog from '@/components/publish/PublishDialog';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/context/AuthContext';
import { usePendingDeletion } from '@/context/PendingDeletionContext';
import { bookMovieAction } from '@/lib/bookMovie';
import { editedLabel } from '@/lib/libraryBooks';
import { cn } from '@/lib/utils';

/** One book in the library. `book` comes from `useLibraryBooks`. */
const BookCard = ({ book, movieSummary, movieSummaryLoading = false }) => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { bookId, title } = book;
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  const [watching, setWatching] = useState(false);
  const { requestBookDeletion } = usePendingDeletion();

  const movie = bookMovieAction(bookId, movieSummary);
  const MovieIcon = movie.state === 'ready' ? Play : Clapperboard;
  const openMovie = () => (movie.state === 'ready' ? setWatching(true) : navigate(movie.href));

  return (
    <>
      <article data-testid={`book-card-${bookId}`} className="group relative flex h-full min-w-0 flex-col">
        <Link
          to={`/book/${bookId}/view`}
          aria-label={`Open ${title}`}
          className="block rounded-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          <BookCoverPanel book={book}>
            {book.published && (
              <span data-testid={`book-card-public-badge-${bookId}`} className="absolute right-2.5 top-2.5 rounded-control bg-black/70 px-2 py-0.5 text-tiny font-medium text-white backdrop-blur-sm">Public</span>
            )}
          </BookCoverPanel>
        </Link>

        <div className="mt-3 flex items-start justify-between gap-2">
          <h3 className="line-clamp-2 min-w-0 break-words text-body font-medium text-foreground" title={title}>{title}</h3>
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

        {/* The one movie action that fits the book, which also says how far its movie is. Its place is kept while that loads. */}
        <div className="flex items-center justify-between gap-2">
          <p className="shrink-0 text-control text-muted-foreground">{editedLabel(book.updatedAt)}</p>
          <Button
            data-testid={`book-card-movie-action-${bookId}`}
            data-movie-state={movie.state}
            variant="ghost"
            size="sm"
            onClick={openMovie}
            title={[movie.status, movie.detail].filter(Boolean).join('\n')}
            className={cn('ml-auto min-w-0 gap-1.5 px-2 text-control text-muted-foreground', movieSummaryLoading && 'invisible')}
          >
            {movie.state === 'in-progress'
              ? <Loader2 aria-hidden="true" className="h-3.5 w-3.5 shrink-0 animate-spin motion-reduce:animate-none" />
              : <MovieIcon aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />}
            <span className="truncate">{movie.actionLabel}</span>
          </Button>
        </div>

        {movie.state === 'ready' && (
          <MovieWatchDialog bookId={bookId} bookTitle={title} movies={movie.movies} open={watching} onOpenChange={setWatching} />
        )}
      </article>

      <PublishDialog bookId={bookId} open={publishOpen} onOpenChange={setPublishOpen} />
      <BookDeleteDialog
        bookId={bookId}
        title={title}
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        onConfirm={() => { setConfirmOpen(false); requestBookDeletion({ bookId, title }); }}
      />
    </>
  );
};

export default BookCard;
