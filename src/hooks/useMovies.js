import { useCallback, useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/context/AuthContext';
import { isMovieActive, newerMovie } from '@/lib/movies';
import { getMovie, getMovieFormats, listMovies, streamMovie } from '@/services/moviesService';

const RECONNECT_MS = 5_000;

/** What this account may make and the prices. `data.available` is false when movies are off for it. */
export const useMovieFormats = () => {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['movie-formats', user?.uid],
    queryFn: getMovieFormats,
    enabled: !!user?.uid,
    staleTime: 5 * 60_000,
    retry: 1,
    refetchOnWindowFocus: false,
  });
};

/** The movies and shorts of a book, newest first. Refreshes while one is being made. */
export const useBookMovies = (bookId, enabled = true) => {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['book-movies', user?.uid, bookId],
    queryFn: ({ signal }) => listMovies(bookId, { signal }),
    enabled: !!user?.uid && !!bookId && enabled,
    retry: 1,
    refetchInterval: ({ state }) => (state.data?.some(isMovieActive) ? 10_000 : false),
  });
};

const pause = (ms, signal) => new Promise((resolve) => {
  const timer = setTimeout(resolve, ms);
  signal.addEventListener('abort', () => {
    clearTimeout(timer);
    resolve();
  }, { once: true });
});

/** One movie, kept current while the server works on it. `setMovie` shows the answer of a change at once. */
export const useMovie = (bookId, movieId) => {
  const { user } = useAuth();
  const client = useQueryClient();
  const uid = user?.uid;
  const query = useQuery({
    queryKey: ['movie', uid, bookId, movieId],
    queryFn: ({ signal }) => getMovie({ bookId, movieId }, { signal }),
    enabled: !!uid && !!bookId && !!movieId,
    retry: (count, error) => count < 2 && !(error.status >= 400 && error.status < 500),
    refetchOnWindowFocus: false,
  });
  const setMovie = useCallback((movie) => {
    client.setQueryData(['movie', uid, bookId, movieId], (current) => newerMovie(current, movie));
  }, [client, uid, bookId, movieId]);

  // Library cards and book pages show the same movie from their own summary.
  const status = query.data?.status;
  useEffect(() => {
    if (status) client.invalidateQueries({ queryKey: ['book-movie-summaries'] });
  }, [client, status]);

  const active = isMovieActive(query.data);
  useEffect(() => {
    if (!active) return undefined;
    const controller = new AbortController();
    const { signal } = controller;
    const show = (movie) => {
      if (!signal.aborted) setMovie(movie);
    };
    // The stream closes after half an hour, and proxies may close it sooner, so it is opened again until the
    // movie stops moving. That turns `active` off, which ends this effect.
    (async () => {
      while (!signal.aborted) {
        try {
          await streamMovie({ bookId, movieId }, { signal, onMovie: show });
        } catch {
          // Shown state stays; the read below tries again.
        }
        await pause(RECONNECT_MS, signal);
        if (signal.aborted) return;
        await getMovie({ bookId, movieId }, { signal }).then(show, () => {});
      }
    })();
    return () => controller.abort();
  }, [active, bookId, movieId, setMovie]);

  return { movie: query.data, loading: query.isLoading, error: query.error, reload: query.refetch, setMovie };
};
