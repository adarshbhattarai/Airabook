import React, { useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Clapperboard, PlusCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import CreateVideoDialog from '@/components/movies/CreateVideoDialog';
import MovieStatusPill from '@/components/movies/MovieStatusPill';
import { useBookMovies, useMovieFormats } from '@/hooks/useMovies';
import { formatDuration, movieStatus, movieUrl } from '@/lib/movies';

const ACTIONS = { AWAITING_APPROVAL: 'Review plan', COMPLETED: 'Watch', NEEDS_ATTENTION: 'Fix' };

const facts = (movie) => [
  movie.outputType === 'SHORT' ? 'Short' : 'Movie',
  movie.durationMs > 0 && formatDuration(movie.durationMs),
  movie.aspects?.[0],
  movie.status === 'RENDERING' && `${movie.readyItems} of ${movie.items} parts done`,
  movie.createdAt && new Date(movie.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
].filter(Boolean).join(' · ');

/**
 * The movies and shorts made from a book, and the button that starts a new one. Renders nothing for an account
 * without movies, and then calls `onUnavailable` if the page was opened to create one.
 */
export default function BookVideos({ bookId, bookTitle, instruction, creating, onCreatingChange, onUnavailable }) {
  const navigate = useNavigate();
  const client = useQueryClient();
  const formats = useMovieFormats();
  const available = formats.data?.available === true;
  const unavailable = formats.isError || formats.data?.available === false;
  const movies = useBookMovies(bookId, available);

  useEffect(() => {
    if (creating && unavailable) onUnavailable();
  }, [creating, unavailable, onUnavailable]);

  if (!available) return null;

  const created = (movie) => {
    client.invalidateQueries({ queryKey: ['book-movies'] });
    navigate(movieUrl(bookId, movie.movieId));
  };

  return (
    <section aria-labelledby="book-videos-title" data-testid="book-videos"
      className="movies-card rounded-2xl border border-app-gray-100 bg-white p-5 shadow-appSoft">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="book-videos-title" className="text-lg font-semibold text-app-gray-900">Videos from this book</h2>
          <p className="text-sm text-app-gray-600">Narrated movies and shorts, planned from your pages.</p>
        </div>
        <Button variant="appPrimary" size="sm" onClick={() => onCreatingChange(true)} data-testid="create-video-open">
          <PlusCircle aria-hidden="true" className="mr-2 h-4 w-4" />
          Create video
        </Button>
      </div>

      {movies.isLoading && <p role="status" className="mt-4 text-sm text-app-gray-600">Loading videos…</p>}
      {movies.isError && (
        <p role="alert" className="movies-feedback-error mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          The videos could not be loaded.{' '}
          <button type="button" className="font-semibold underline" onClick={() => movies.refetch()}>Try again</button>
        </p>
      )}
      {movies.data?.length === 0 && (
        <p className="mt-4 text-sm text-app-gray-600" data-testid="book-videos-empty">
          No videos yet. You see the plan and the price before anything is charged.
        </p>
      )}
      {movies.data?.length > 0 && (
        <ul className="mt-4 divide-y divide-app-gray-100 border-t border-app-gray-100">
          {movies.data.map((movie) => (
            <li key={movie.movieId}>
              <Link to={movieUrl(bookId, movie.movieId)} data-testid={`book-video-${movie.movieId}`}
                className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
                <span aria-hidden="true" className="flex h-10 w-16 shrink-0 items-center justify-center rounded-lg bg-[#242438] text-violet-200">
                  <Clapperboard className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1 basis-40">
                  <span className="block truncate text-sm font-semibold text-app-gray-900">{movie.title || bookTitle || 'Video'}</span>
                  <span className="block text-xs text-app-gray-600">{facts(movie)}</span>
                </span>
                <MovieStatusPill status={movieStatus(movie.status)} />
                <span className="text-sm font-semibold text-app-iris">{ACTIONS[movie.status] || 'Open'}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <CreateVideoDialog open={creating} onOpenChange={onCreatingChange} bookId={bookId} bookTitle={bookTitle}
        instruction={instruction} formats={formats.data} onCreated={created} />
    </section>
  );
}
