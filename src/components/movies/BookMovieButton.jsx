import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Clapperboard, Loader2, Play } from 'lucide-react';
import MovieWatchDialog from '@/components/movies/MovieWatchDialog';
import { Button } from '@/components/ui/button';
import { bookMovieAction } from '@/lib/bookMovie';
import { useBookMovieSummaries } from '@/hooks/useBookMovieSummaries';

/**
 * The book header's movie entry point: "Watch movie" plays a finished movie right there, "Generate movie" starts
 * one, and in between it leads to the next step. People who can only read the book see it when there is a movie.
 */
const BookMovieButton = ({ bookId, bookTitle, className = '', beforeNavigate, canCreate = true }) => {
  const navigate = useNavigate();
  const [watching, setWatching] = useState(false);
  const { summaries, loading } = useBookMovieSummaries(bookId ? [bookId] : []);
  if (!bookId) return null;
  const movie = bookMovieAction(bookId, summaries[bookId]);
  const Icon = movie.state === 'ready' ? Play : Clapperboard;
  if (!canCreate && movie.state !== 'ready') return null;

  const open = () => {
    if (movie.state === 'ready') setWatching(true);
    else (beforeNavigate || navigate)(movie.href);
  };

  return (
    <>
      <Button
        variant="outline"
        onClick={open}
        title={movie.detail}
        data-testid="book-movie-button"
        data-movie-state={movie.state}
        className={`group/movie flex items-center gap-2 h-8 pl-1 pr-3 text-xs ${className}`}
      >
        <span
          aria-hidden="true"
          className="relative flex h-6 w-6 shrink-0 items-center justify-center rounded-[5px] bg-gradient-to-br from-indigo-500 via-violet-500 to-fuchsia-500 text-white shadow-sm transition-transform group-hover/movie:scale-105"
        >
          <Icon className="h-3.5 w-3.5" fill={movie.state === 'ready' ? 'currentColor' : 'none'} />
          {movie.state === 'ready' && (
            <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full border border-white bg-emerald-400" />
          )}
        </span>
        <span className="whitespace-nowrap">{movie.actionLabel}</span>
        {!loading && movie.state === 'none' && (
          <span className="hidden font-normal text-app-gray-500 lg:inline">from this book</span>
        )}
        {movie.state === 'in-progress' && <Loader2 aria-hidden="true" className="h-3 w-3 animate-spin" />}
      </Button>
      {movie.state === 'ready' && (
        <MovieWatchDialog bookId={bookId} bookTitle={bookTitle} movies={movie.movies} open={watching} onOpenChange={setWatching}
          onNavigate={beforeNavigate} canCreate={canCreate} />
      )}
    </>
  );
};

export default BookMovieButton;
