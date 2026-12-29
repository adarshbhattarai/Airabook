// Pure helpers for the paginated library lists on Books and Movies.

const COVER_PALETTES = [
  'from-[#1c2443] via-[#525e96] to-[#b99ac7]',
  'from-[#173c3a] via-[#437365] to-[#b4bd83]',
  'from-[#493541] via-[#985f55] to-[#e3b587]',
];

/** Gradient for a book without a cover image. The same book always gets the same one. */
export const bookCoverPalette = (bookId = '') => (
  COVER_PALETTES[Array.from(bookId).reduce((sum, char) => sum + char.charCodeAt(0), 0) % COVER_PALETTES.length]
);

// Background and text color of the covers on Books. bookCoverArt.js has one drawing for each, in this order.
const COVER_COLORS = [
  ['#f6c667', '#173f3b'], ['#1e6fb8', '#ffffff'], ['#bfe0e8', '#1b3a57'], ['#f3b7c2', '#5a1230'],
  ['#173f3b', '#ffffff'], ['#c8371f', '#fff4e2'], ['#2b2150', '#ffffff'], ['#8fc9a3', '#15382a'],
];

/** Which of the covers a book without a cover image gets. */
export const bookCoverIndex = (bookId = '') => (
  Array.from(bookId).reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) >>> 0, 0) % COVER_COLORS.length
);

/** Colors for a book without a cover image, picked by its id so they never change. Nothing is saved. */
export const bookCoverColors = (bookId = '') => {
  const [backgroundColor, color] = COVER_COLORS[bookCoverIndex(bookId)];
  return { backgroundColor, color };
};

/** A movie made without a book is stored in a hidden book of its own, which is no book to the user. */
export const isMovieBook = (data) => data?.kind === 'MOVIE';

/**
 * Turns a `books` document into what a library card shows. `accessEntry` is the book's entry in the
 * user document, which holds the cover picked from the book's media when the book itself has none.
 */
export const toLibraryBook = (bookId, data = {}, accessEntry = {}) => ({
  bookId,
  ownerId: data.ownerId || null,
  title: data.babyName || data.title || accessEntry.title || 'Untitled Book',
  coverImage: data.coverImageUrl || data.mediaCoverUrl || accessEntry.coverImage || accessEntry.coverImageUrl || null,
  // Set by the publishing function when a copy of the book or its movie is public.
  published: Boolean(data.published?.book || data.published?.movie),
  // Set on the hidden book behind a movie that was made from an idea. Only the Movie library lists it.
  ...(isMovieBook(data) ? { movieId: data.movieId } : {}),
  updatedAt: typeof data.updatedAt?.toMillis === 'function' ? data.updatedAt.toMillis() : null,
});

/** The books edited last, newest first. Books without a date come last. */
export const newestBooks = (books, count) => (
  [...books].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)).slice(0, count)
);

/** "Edited Dec 20", with the year when it is not the current one. Empty when the date is unknown. */
export const editedLabel = (updatedAt, now = new Date()) => {
  if (!updatedAt) return '';
  const date = new Date(updatedAt);
  const sameYear = date.getFullYear() === now.getFullYear();
  return `Edited ${date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    ...(sameYear ? {} : { year: 'numeric' }),
  })}`;
};

/** Position text and button states for a pager. `pageIndex` counts from 0. */
export const pagerState = ({ pageIndex, pageSize, total }) => {
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const first = total === 0 ? 0 : pageIndex * pageSize + 1;
  return {
    pageCount,
    first,
    last: Math.min(total, (pageIndex + 1) * pageSize),
    hasPrevious: pageIndex > 0,
    hasNext: pageIndex + 1 < pageCount,
  };
};
