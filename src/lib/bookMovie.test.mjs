import { test } from 'node:test';
import assert from 'node:assert/strict';
import { anyMovieInProgress, bookMovieAction, bookMovieClipsUrl, bookMovieGenerateUrl, bookMovieWatchUrl } from './bookMovie.js';

test('a book without a summary opens its movies and shows no badge', () => {
  const action = bookMovieAction('book-1', undefined);
  assert.equal(action.state, 'unknown');
  assert.equal(action.badge, null);
  assert.equal(action.actionLabel, 'Movies');
  assert.equal(action.href, '/movies?bookId=book-1');
});

test('a book with no clips asks to generate a movie', () => {
  const action = bookMovieAction('book-1', { bookId: 'book-1', state: 'NONE', totalClips: 0 });
  assert.equal(action.state, 'none');
  assert.equal(action.badge, null);
  assert.equal(action.status, 'No movie yet');
  assert.equal(action.actionLabel, 'Generate movie');
  assert.equal(action.href, bookMovieGenerateUrl('book-1'));
});

test('a finished movie plays, and Edit opens its timeline', () => {
  const short = { movieId: 'm2', title: 'Thought', outputType: 'SHORT', durationMs: 33_100, own: true };
  const action = bookMovieAction('book-1', { state: 'NONE', movies: [short] });
  assert.equal(action.state, 'ready');
  assert.equal(action.badge, 'Movie ready');
  assert.equal(action.actionLabel, 'Watch movie');
  assert.equal(action.status, 'Short · 0:33');
  assert.equal(action.editHref, '/movies/book-1/m2?edit=1');
  assert.deepEqual(action.movies, [short]);

  const more = bookMovieAction('book-1', {
    state: 'READY', totalClips: 2, movies: [{ ...short, own: false }, { movieId: 'm1' }], unfinishedMovie: { movieId: 'm3', status: 'RENDERING' },
  });
  assert.equal(more.status, 'Short · 0:33 · 1 more · another being made');
  // Only its maker can change a movie, so Edit opens the page clips.
  assert.equal(more.editHref, bookMovieClipsUrl('book-1'));
});

test('a movie made from an idea never leads to a book', () => {
  for (const summary of [undefined, { state: 'NONE', movies: [] }, { state: 'IN_PROGRESS', activeClips: 2, movies: [], unfinishedMovie: null }]) {
    const action = bookMovieAction('movie_1', summary, 'mov_1');
    assert.equal(action.href, '/movies/movie_1/mov_1');
    assert.equal(action.actionLabel, 'Open movie');
    assert.equal(action.editHref, null);
  }
  const planned = bookMovieAction('movie_1', { state: 'NONE', movies: [], unfinishedMovie: { movieId: 'mov_1', status: 'AWAITING_APPROVAL' } }, 'mov_1');
  assert.equal(planned.actionLabel, 'Review plan');
  assert.equal(bookMovieAction('movie_1', { movies: [{ movieId: 'mov_1', own: true }] }, 'mov_1').state, 'ready');
});

test('page clips alone are not a movie', () => {
  const action = bookMovieAction('book-1', { state: 'READY', readyPages: 3, totalClips: 3, movies: [] });
  assert.equal(action.state, 'none');
  assert.equal(action.badge, null);
  assert.equal(action.status, 'No movie yet · 3 pages with clips');
  assert.equal(action.actionLabel, 'Generate movie');
  assert.equal(action.editHref, bookMovieClipsUrl('book-1'));
});

test('an unfinished movie leads to its next step', () => {
  const step = (status) => bookMovieAction('b', { state: 'NONE', movies: [], unfinishedMovie: { movieId: 'm', status } });
  assert.equal(step('RENDERING').state, 'in-progress');
  assert.equal(step('RENDERING').actionLabel, 'View progress');
  assert.equal(step('AWAITING_APPROVAL').actionLabel, 'Review plan');
  assert.equal(step('CLIPS_READY').actionLabel, 'Finish movie');
  assert.equal(step('CLIPS_READY').href, '/movies/b/m');
});

test('clips being made and drafts to review get their own labels', () => {
  const making = bookMovieAction('b', { state: 'IN_PROGRESS', activeClips: 2 });
  assert.equal(making.badge, 'Clips in progress');
  assert.equal(making.detail, '2 clips being made.');
  assert.equal(making.href, '/movies?bookId=b');

  const review = bookMovieAction('b', { state: 'NEEDS_REVIEW', reviewClips: 1 });
  assert.equal(review.badge, 'Clips to review');
  assert.equal(review.detail, '1 clip draft waiting for your review.');
  assert.equal(review.status, '1 draft to review');
  assert.equal(making.status, '2 clips in progress');
  assert.equal(review.href, '/movies?bookId=b&mode=edit');
});

test('book ids are encoded in the Movies links', () => {
  assert.equal(bookMovieWatchUrl('a b&c'), '/movies?bookId=a+b%26c');
});

test('polling continues only while a clip or movie is being made', () => {
  assert.equal(anyMovieInProgress({}), false);
  assert.equal(anyMovieInProgress({ a: { state: 'READY', activeClips: 0 } }), false);
  assert.equal(anyMovieInProgress({ a: { state: 'READY', activeClips: 1 } }), true);
  assert.equal(anyMovieInProgress({ a: { state: 'IN_PROGRESS' } }), true);
  assert.equal(anyMovieInProgress({ a: { state: 'NONE', unfinishedMovie: { status: 'PLANNING' } } }), true);
  assert.equal(anyMovieInProgress({ a: { state: 'NONE', unfinishedMovie: { status: 'AWAITING_APPROVAL' } } }), false);
  assert.equal(anyMovieInProgress({ a: { state: 'NONE', movies: [{ status: 'STITCHING' }] } }), true);
});
