import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Clapperboard, Loader2, PencilLine, Play } from 'lucide-react';
import MovieWatchDialog from '@/components/movies/MovieWatchDialog';
import { bookMovieAction } from '@/lib/bookMovie';
import { bookCoverPalette } from '@/lib/libraryBooks';

/** A book in the Movie library. A finished movie plays in a panel; otherwise the card offers the next step. */
export default function MovieLibraryCard({ book, summary, summaryLoading = false }) {
  const navigate = useNavigate();
  const [failedCover, setFailedCover] = useState(null);
  const [watching, setWatching] = useState(false);
  const hasCover = book.coverImage && failedCover !== book.coverImage;
  const movie = bookMovieAction(book.bookId, summary);
  const ready = movie.state === 'ready';
  const Icon = movie.state === 'in-progress' ? Loader2 : Clapperboard;

  return (
    <article className="group min-w-0">
      <div className={`relative isolate aspect-video overflow-hidden rounded-card border border-border bg-gradient-to-tr ${bookCoverPalette(book.bookId)}`}>
        <div aria-hidden="true" className="absolute -right-8 -top-24 h-72 w-72 rounded-full border-[32px] border-white/10" />
        {hasCover && (
          <img loading="lazy" alt="" src={book.coverImage} onError={() => setFailedCover(book.coverImage)} className="absolute inset-0 h-full w-full object-cover" />
        )}
        <div className="absolute inset-0 bg-black/20" />
        <button
          type="button"
          aria-label={`${ready ? 'Play movie' : movie.actionLabel}: ${book.title}`}
          data-testid={`movies-book-card-${book.bookId}`}
          data-movie-state={movie.state}
          onClick={() => (ready ? setWatching(true) : navigate(movie.href))}
          className="absolute inset-0 flex items-center justify-center focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white"
        >
          {ready ? (
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#fff] !text-[#14151c] transition group-hover:scale-105">
              <Play aria-hidden="true" size={20} fill="currentColor" className="ml-0.5" />
            </span>
          ) : !summaryLoading && (
            <span className="inline-flex min-h-9 items-center gap-2 rounded-control bg-[#fff] px-3 text-control font-medium !text-[#14151c] transition group-hover:scale-105">
              <Icon aria-hidden="true" size={16} className={movie.state === 'in-progress' ? 'animate-spin' : undefined} />
              {movie.actionLabel}
            </span>
          )}
        </button>
        {movie.editHref && !summaryLoading && (
          <button
            type="button"
            aria-label={`Edit movie: ${book.title}`}
            data-testid={`movies-book-edit-${book.bookId}`}
            onClick={() => navigate(movie.editHref)}
            className="absolute right-2.5 top-2.5 inline-flex min-h-8 items-center gap-1.5 rounded-control bg-black/75 px-2.5 text-small font-medium !text-white transition hover:bg-black focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <PencilLine aria-hidden="true" size={14} />
            Edit
          </button>
        )}
      </div>
      <h2 className="mt-2.5 truncate text-body font-medium text-foreground">{book.title}</h2>
      <p className="min-h-5 truncate text-control text-muted-foreground" title={movie.detail}>{summaryLoading ? 'Checking movie…' : movie.status}</p>
      {ready && <MovieWatchDialog bookId={book.bookId} bookTitle={book.title} movies={movie.movies} open={watching} onOpenChange={setWatching} />}
    </article>
  );
}
