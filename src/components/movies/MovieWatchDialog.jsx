import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Download, PencilLine, PlusCircle, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { bookMovieGenerateUrl, movieFacts } from '@/lib/bookMovie';
import { movieEditUrl } from '@/lib/movies';
import { cn } from '@/lib/utils';

/**
 * Plays the finished movies of a book, newest first, where the user is. `movies` comes from the book's movie
 * summary. `canCreate` is false for people who can only read the book.
 */
export default function MovieWatchDialog({ bookId, bookTitle, movies, open, onOpenChange, onNavigate, canCreate = true }) {
  const navigate = useNavigate();
  const client = useQueryClient();
  const [selectedId, setSelectedId] = useState('');
  const [failedUrl, setFailedUrl] = useState('');
  const movie = movies.find((entry) => entry.movieId === selectedId) || movies[0];
  if (!movie) return null;

  const title = movie.title || bookTitle || 'Movie';
  const go = (href) => {
    onOpenChange(false);
    (onNavigate || navigate)(href);
  };
  // Joining a movie again replaces its file, so an old link stops working. A fresh summary has the new one.
  const refresh = () => {
    setFailedUrl('');
    client.invalidateQueries({ queryKey: ['book-movie-summaries'] });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="movies-card max-h-full max-w-4xl overflow-y-auto rounded-2xl border border-app-gray-100 bg-white p-4 shadow-xl sm:p-5" data-testid="movie-watch-dialog">
        <div className="mb-3 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <DialogTitle className="truncate text-lg font-semibold leading-snug text-app-gray-900">{title}</DialogTitle>
            <DialogDescription className="mt-0.5 text-sm text-app-gray-600">
              {[movieFacts(movie), bookTitle !== title && bookTitle].filter(Boolean).join(' · ')}
            </DialogDescription>
          </div>
          <DialogClose asChild>
            <Button variant="ghost" size="icon" className="h-9 w-9 shrink-0" aria-label="Close movie" data-testid="movie-watch-close">
              <X aria-hidden="true" className="h-4 w-4" />
            </Button>
          </DialogClose>
        </div>

        {failedUrl === movie.videoUrl ? (
          <div role="alert" className="flex aspect-video flex-col items-center justify-center gap-3 rounded-xl bg-[#14151c] p-6 text-center text-sm text-white" data-testid="movie-watch-error">
            This movie could not be played. It may have been joined again.
            <Button variant="outline" size="sm" onClick={refresh}>Try again</Button>
          </div>
        ) : (
          <video key={movie.videoUrl} src={movie.videoUrl} poster={movie.posterUrl || undefined} controls autoPlay playsInline
            aria-label={title} data-testid="movie-watch-player" onError={() => setFailedUrl(movie.videoUrl)}
            className={cn('w-full rounded-xl bg-[#14151c] object-contain', movie.aspect === '9:16' ? 'h-[60vh]' : 'aspect-video max-h-[65vh]')} />
        )}

        {movies.length > 1 && (
          <div role="group" aria-label="Movies of this book" className="mt-4 flex gap-2 overflow-x-auto pb-1">
            {movies.map((entry) => (
              <Button key={entry.movieId} size="sm" variant={entry === movie ? 'secondary' : 'outline'} aria-pressed={entry === movie}
                className="h-auto max-w-56 shrink-0 flex-col items-start gap-0 px-3 py-2 text-left" data-testid={`movie-watch-pick-${entry.movieId}`}
                onClick={() => setSelectedId(entry.movieId)}>
                <span className="w-full truncate">{entry.title || 'Movie'}</span>
                <span className="text-xs font-normal">{movieFacts(entry)}</span>
              </Button>
            ))}
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-2.5">
          {movie.own && (
            <Button variant="outline" size="sm" onClick={() => go(movieEditUrl(bookId, movie.movieId))} data-testid="movie-watch-edit">
              <PencilLine aria-hidden="true" className="mr-2 h-4 w-4" />Edit
            </Button>
          )}
          <Button asChild variant="outline" size="sm">
            <a href={movie.videoUrl} download target="_blank" rel="noreferrer" data-testid="movie-watch-download">
              <Download aria-hidden="true" className="mr-2 h-4 w-4" />Download
            </a>
          </Button>
          {canCreate && (
            <Button variant="outline" size="sm" className="sm:ml-auto" onClick={() => go(bookMovieGenerateUrl(bookId))} data-testid="movie-watch-create">
              <PlusCircle aria-hidden="true" className="mr-2 h-4 w-4" />New movie
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
