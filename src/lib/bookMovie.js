// Decides what the Books library card and the book header show for a book's movie, from the summary
// Spring returns for GET /api/v1/videos/book-summaries.

/** Where the movie of a book is watched (the Movies preview of its clips). */
export const bookMovieWatchUrl = (bookId) => `/movies?${new URLSearchParams({ bookId }).toString()}`;

/** Where a movie is started: the Movies page of the book with the Create video dialog open. */
export const bookMovieGenerateUrl = (bookId) => (
  `/movies?${new URLSearchParams({ bookId, create: 'video' }).toString()}`
);

/** The page by page clip editor, where drafts wait for a review. */
export const bookMovieClipsUrl = (bookId) => `/movies?${new URLSearchParams({ bookId, mode: 'edit' }).toString()}`;

const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

/**
 * Returns what to show for one book:
 * - `state`: ready, in-progress, review, none or unknown (summary not loaded or the lookup failed)
 * - `badge`: short text for the cover badge, or null when there is nothing to show
 * - `status`: a short line beside the card's button
 * - `detail`: a longer line for a tooltip or screen readers
 * - `actionLabel` and `href`: the main button
 */
export const bookMovieAction = (bookId, summary) => {
  if (!summary) {
    return {
      state: 'unknown',
      badge: null,
      status: '',
      detail: 'Turn this book into a movie.',
      actionLabel: 'Generate movie',
      href: bookMovieGenerateUrl(bookId),
    };
  }
  const readyPages = Number(summary.readyPages) || 0;
  const activeClips = Number(summary.activeClips) || 0;
  const reviewClips = Number(summary.reviewClips) || 0;

  switch (summary.state) {
    case 'READY':
      return {
        state: 'ready',
        badge: 'Movie ready',
        status: plural(readyPages, 'page') + ' with clips',
        detail: activeClips > 0
          ? `${plural(readyPages, 'page')} with clips, ${plural(activeClips, 'more clip')} in progress.`
          : `${plural(readyPages, 'page')} with clips.`,
        actionLabel: 'Watch movie',
        href: bookMovieWatchUrl(bookId),
      };
    case 'IN_PROGRESS':
      return {
        state: 'in-progress',
        badge: 'Movie in progress',
        status: `${plural(activeClips, 'clip')} in progress`,
        detail: `${plural(activeClips, 'clip')} being made.`,
        actionLabel: 'View progress',
        href: bookMovieWatchUrl(bookId),
      };
    case 'NEEDS_REVIEW':
      return {
        state: 'review',
        badge: 'Clips to review',
        status: `${plural(reviewClips, 'draft')} to review`,
        detail: `${plural(reviewClips, 'clip draft')} waiting for your review.`,
        actionLabel: 'Review clips',
        href: bookMovieClipsUrl(bookId),
      };
    default:
      return {
        state: 'none',
        badge: null,
        status: 'No movie yet',
        detail: 'No movie yet. Turn this book into a movie.',
        actionLabel: 'Generate movie',
        href: bookMovieGenerateUrl(bookId),
      };
  }
};

/** Poll again while any book is still being made, so the badge moves to ready without a refresh. */
export const anyMovieInProgress = (summaries) => Object.values(summaries || {})
  .some((summary) => summary?.state === 'IN_PROGRESS' || (Number(summary?.activeClips) || 0) > 0);
