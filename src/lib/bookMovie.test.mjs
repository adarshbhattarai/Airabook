import { test } from 'node:test';
import assert from 'node:assert/strict';
import { anyMovieInProgress, bookMovieAction, bookMovieGenerateUrl, bookMovieWatchUrl } from './bookMovie.js';

test('a book without a summary still offers Generate movie and shows no badge', () => {
  const action = bookMovieAction('book-1', undefined);
  assert.equal(action.state, 'unknown');
  assert.equal(action.badge, null);
  assert.equal(action.actionLabel, 'Generate movie');
  assert.equal(action.href, '/movies?bookId=book-1&create=video');
});

test('a book with no clips asks to generate a movie', () => {
  const action = bookMovieAction('book-1', { bookId: 'book-1', state: 'NONE', totalClips: 0 });
  assert.equal(action.state, 'none');
  assert.equal(action.badge, null);
  assert.equal(action.status, 'No movie yet');
  assert.equal(action.actionLabel, 'Generate movie');
  assert.equal(action.href, bookMovieGenerateUrl('book-1'));
});

test('a ready movie shows the badge and opens the player', () => {
  const action = bookMovieAction('book-1', { state: 'READY', readyPages: 3, activeClips: 1 });
  assert.equal(action.state, 'ready');
  assert.equal(action.badge, 'Movie ready');
  assert.equal(action.actionLabel, 'Watch movie');
  assert.equal(action.href, bookMovieWatchUrl('book-1'));
  assert.equal(action.status, '3 pages with clips');
  assert.equal(action.detail, '3 pages with clips, 1 more clip in progress.');
});

test('a movie being made and drafts to review get their own labels', () => {
  const making = bookMovieAction('b', { state: 'IN_PROGRESS', activeClips: 2 });
  assert.equal(making.badge, 'Movie in progress');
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

test('polling continues only while a clip is being made', () => {
  assert.equal(anyMovieInProgress({}), false);
  assert.equal(anyMovieInProgress({ a: { state: 'READY', activeClips: 0 } }), false);
  assert.equal(anyMovieInProgress({ a: { state: 'READY', activeClips: 1 } }), true);
  assert.equal(anyMovieInProgress({ a: { state: 'IN_PROGRESS' } }), true);
});
