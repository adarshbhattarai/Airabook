// Small text and link helpers shared by the published cards, the reader and the Publish dialog.

export const publicationPath = (id) => `/p/${encodeURIComponent(id)}`;

const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

/** "24 pages" for a book, "6 clips" for a movie. */
export const publicationLength = (kind, partCount) => plural(Number(partCount) || 0, kind === 'movie' ? 'clip' : 'page');

/** The page number asked for in the address, kept inside the book. */
export const clampPage = (value, partCount) => {
  const page = Number.parseInt(value, 10);
  if (!Number.isFinite(page) || page < 1) return 1;
  return Math.min(page, Math.max(1, Number(partCount) || 1));
};

/** What to choose first: what is already public, else a finished movie, else the book. */
export const defaultKind = (options) => {
  if (options?.movie?.published) return 'movie';
  if (options?.book?.published) return 'book';
  return options?.movie?.parts ? 'movie' : 'book';
};
