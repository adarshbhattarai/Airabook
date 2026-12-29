// Decides what the Books library card and the book header show for a book's movie, from the summary
// Spring returns for GET /api/v1/videos/book-summaries: finished movies first, then the movie being made,
// then the clips of single pages.

import { formatDuration, isMovieActive, movieEditUrl, movieUrl } from './movies.js';

/** The Movies page of a book: its movies and page clips. */
export const bookMovieWatchUrl = (bookId) => `/movies?${new URLSearchParams({ bookId }).toString()}`;

/** Where a movie is started: the Movies page of the book with the Create video dialog open. */
export const bookMovieGenerateUrl = (bookId) => (
  `/movies?${new URLSearchParams({ bookId, create: 'video' }).toString()}`
);

/** The page by page clip editor, where drafts wait for a review. */
export const bookMovieClipsUrl = (bookId) => `/movies?${new URLSearchParams({ bookId, mode: 'edit' }).toString()}`;

const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

/** For example "Short · 0:33". */
export const movieFacts = (movie) => [
  movie.outputType === 'SHORT' ? 'Short' : 'Movie',
  movie.durationMs > 0 && formatDuration(movie.durationMs),
].filter(Boolean).join(' · ');

/**
 * Returns what to show for one book. `movieId` is only set for a movie that was made without a book:
 * - `state`: ready, in-progress, review, none or unknown (summary not loaded or the lookup failed)
 * - `badge`: short text for the cover badge, or null when there is nothing to show
 * - `status`: a short line beside the card's button
 * - `detail`: a longer line for a tooltip or screen readers
 * - `actionLabel` and `href`: the main button. When the state is ready, the button plays `movies` instead
 * - `editHref`: where Edit goes, or null when there is nothing this user can edit
 * - `movies`: the finished movies, newest first
 */
export const bookMovieAction = (bookId, summary, movieId) => {
  // A movie made from an idea has no book to go to, so everything leads to the movie itself.
  const ownMovie = movieId && !summary?.movies?.length && !summary?.unfinishedMovie;
  if (ownMovie) {
    return {
      state: summary ? 'none' : 'unknown',
      badge: null,
      status: summary ? 'Not finished' : '',
      detail: 'Open this movie.',
      actionLabel: 'Open movie',
      href: movieUrl(bookId, movieId),
      editHref: null,
      movies: [],
    };
  }
  if (!summary) {
    return {
      state: 'unknown',
      badge: null,
      status: '',
      detail: 'Open the movies of this book.',
      actionLabel: 'Movies',
      href: bookMovieWatchUrl(bookId),
      editHref: bookMovieClipsUrl(bookId),
      movies: [],
    };
  }
  const movies = summary.movies || [];
  const making = summary.unfinishedMovie;
  const readyPages = Number(summary.readyPages) || 0;
  const activeClips = Number(summary.activeClips) || 0;
  const reviewClips = Number(summary.reviewClips) || 0;
  const clipsHref = summary.totalClips > 0 ? bookMovieClipsUrl(bookId) : null;

  if (movies.length) {
    const [latest] = movies;
    return {
      state: 'ready',
      badge: 'Movie ready',
      status: [
        movieFacts(latest),
        movies.length > 1 && `${movies.length - 1} more`,
        isMovieActive(making) && 'another being made',
      ].filter(Boolean).join(' · '),
      detail: latest.title || 'Movie ready to watch.',
      actionLabel: 'Watch movie',
      href: movieUrl(bookId, latest.movieId),
      editHref: latest.own ? movieEditUrl(bookId, latest.movieId) : clipsHref,
      movies,
    };
  }
  if (making) {
    const active = isMovieActive(making);
    const planned = making.status === 'AWAITING_APPROVAL';
    return {
      state: active ? 'in-progress' : 'review',
      badge: active ? 'Movie in progress' : planned ? 'Plan to review' : 'Movie to finish',
      status: active ? 'Movie being made' : planned ? 'Plan ready for your approval' : 'Movie waiting for you',
      detail: making.title || 'Movie not finished yet.',
      actionLabel: active ? 'View progress' : planned ? 'Review plan' : 'Finish movie',
      href: movieUrl(bookId, making.movieId),
      editHref: null,
      movies,
    };
  }
  if (summary.state === 'IN_PROGRESS') {
    return {
      state: 'in-progress',
      badge: 'Clips in progress',
      status: `${plural(activeClips, 'clip')} in progress`,
      detail: `${plural(activeClips, 'clip')} being made.`,
      actionLabel: 'View progress',
      href: bookMovieWatchUrl(bookId),
      editHref: clipsHref,
      movies,
    };
  }
  if (summary.state === 'NEEDS_REVIEW') {
    return {
      state: 'review',
      badge: 'Clips to review',
      status: `${plural(reviewClips, 'draft')} to review`,
      detail: `${plural(reviewClips, 'clip draft')} waiting for your review.`,
      actionLabel: 'Review clips',
      href: bookMovieClipsUrl(bookId),
      editHref: null,
      movies,
    };
  }
  return {
    state: 'none',
    badge: null,
    status: readyPages > 0 ? `No movie yet · ${plural(readyPages, 'page')} with clips` : 'No movie yet',
    detail: 'No movie yet. Turn this book into a movie.',
    actionLabel: 'Generate movie',
    href: bookMovieGenerateUrl(bookId),
    editHref: clipsHref,
    movies,
  };
};

/** Poll again while any book is still being made, so the badge moves to ready without a refresh. */
export const anyMovieInProgress = (summaries) => Object.values(summaries || {}).some((summary) => (
  summary?.state === 'IN_PROGRESS' || (Number(summary?.activeClips) || 0) > 0
  || isMovieActive(summary?.unfinishedMovie) || Boolean(summary?.movies?.some(isMovieActive))
));
