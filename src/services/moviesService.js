import { SERVICE_ENDPOINTS } from '@/config/serviceEndpoints';
import { readEventStream, request, springUrl, unwrapResponse } from '@/services/videoJobsService';

// The Spring movies API. Its contract is docs/BOOK_TO_VIDEO.md in the Agent repository.

const url = (path = '', query) => springUrl(`${SERVICE_ENDPOINTS.spring.paths.movies}${path}`, {}, query);
const moviePath = (movieId, action = '') => `/${encodeURIComponent(movieId)}${action}`;
const call = async (target, options) => unwrapResponse(await (await request(target, options)).json());
const change = ({ bookId, movieId }, action, method, body) => (
  call(url(moviePath(movieId, action), { bookId }), { method, body })
);

/** Output types, limits and prices for this account. An account or server without movies gets `available: false`. */
export const getMovieFormats = async ({ signal } = {}) => {
  try {
    return await call(url('/formats'), { signal });
  } catch (error) {
    if (error.status === 403 || error.status === 404) return { available: false };
    throw error;
  }
};

/** `key` makes a repeated request return the movie the first one created. */
export const createMovie = (body, key) => (
  call(url(), { method: 'POST', body, headers: { 'Idempotency-Key': key } })
);

export const listMovies = async (bookId, { signal } = {}) => (
  (await call(url(`/books/${encodeURIComponent(bookId)}`), { signal }))?.movies || []
);

export const listClipPages = async (bookId, { signal } = {}) => (
  (await call(url(`/books/${encodeURIComponent(bookId)}/clip-pages`), { signal }))?.pages || []
);

export const getMovie = ({ bookId, movieId }, { signal } = {}) => (
  call(url(moviePath(movieId), { bookId }), { signal })
);

export const approveMovie = (ids, body) => change(ids, '/approve', 'POST', body);
export const reviseMovie = (ids, instruction) => change(ids, '/revise', 'POST', { instruction: instruction || null });
export const updateMovieTimeline = (ids, body) => change(ids, '/timeline', 'PUT', body);
export const retryMovieItem = (ids, itemId, maxCredits) => (
  change(ids, `/items/${encodeURIComponent(itemId)}/retry`, 'POST', { maxCredits })
);
export const updateMovieLine = (ids, itemId, text) => (
  change(ids, `/items/${encodeURIComponent(itemId)}/narration`, 'PUT', { text })
);
export const writeMovieNarration = (ids) => change(ids, '/narration', 'POST');
export const stitchMovie = (ids, maxCredits) => change(ids, '/stitch', 'POST', { maxCredits });
export const cancelMovie = (ids) => change(ids, '/cancel', 'POST');

/** Calls `onMovie` with each change until the movie waits for the user or the connection ends. */
export const streamMovie = async ({ bookId, movieId }, { signal, onMovie }) => {
  const response = await request(url(moviePath(movieId, '/stream'), { bookId }), {
    signal,
    headers: { Accept: 'text/event-stream' },
  });
  await readEventStream(response, (_type, payload) => {
    if (payload.movie) onMovie(payload.movie);
  });
};
