import test from 'node:test';
import assert from 'node:assert/strict';
import { bookCoverArt } from './bookCoverArt.js';
import { bookCoverColors, bookCoverPalette, editedLabel, newestBooks, pagerState, toLibraryBook } from './libraryBooks.js';

test('a library book prefers the book document over the user document entry', () => {
  const book = toLibraryBook('b1', {
    ownerId: 'u1', babyName: 'New title', coverImageUrl: 'book.png', published: { movie: 1 }, updatedAt: { toMillis: () => 5 },
  }, { title: 'Old title', coverImage: 'old.png' });
  assert.deepEqual(book, { bookId: 'b1', ownerId: 'u1', title: 'New title', coverImage: 'book.png', published: true, updatedAt: 5 });
});

test('only the hidden book of a movie made from an idea carries its movie', () => {
  assert.equal(toLibraryBook('b1', { kind: 'MOVIE', movieId: 'm1' }).movieId, 'm1');
  assert.equal('movieId' in toLibraryBook('b1', { movieId: 'm1' }), false);
});

test('a library book falls back to the user document entry, then to defaults', () => {
  assert.equal(toLibraryBook('b1', {}, { title: 'Entry', coverImage: 'media.png' }).coverImage, 'media.png');
  assert.deepEqual(toLibraryBook('b1'), {
    bookId: 'b1', ownerId: null, title: 'Untitled Book', coverImage: null, published: false, updatedAt: null,
  });
});

test('the newest books come first and an unknown date comes last', () => {
  const books = [{ id: 'a', updatedAt: 1 }, { id: 'b', updatedAt: null }, { id: 'c', updatedAt: 3 }];
  assert.deepEqual(newestBooks(books, 2).map(({ id }) => id), ['c', 'a']);
  assert.deepEqual(newestBooks(books, 9).map(({ id }) => id), ['c', 'a', 'b']);
  assert.equal(books[0].id, 'a');
});

test('the edited label shows the year only for other years', () => {
  const now = new Date(2026, 11, 24);
  assert.equal(editedLabel(new Date(2026, 11, 20).getTime(), now), 'Edited Dec 20');
  assert.equal(editedLabel(new Date(2025, 0, 2).getTime(), now), 'Edited Jan 2, 2025');
  assert.equal(editedLabel(null, now), '');
});

test('the pager knows its range and its ends', () => {
  assert.deepEqual(pagerState({ pageIndex: 0, pageSize: 8, total: 19 }),
    { pageCount: 3, first: 1, last: 8, hasPrevious: false, hasNext: true });
  assert.deepEqual(pagerState({ pageIndex: 2, pageSize: 8, total: 19 }),
    { pageCount: 3, first: 17, last: 19, hasPrevious: true, hasNext: false });
  assert.equal(pagerState({ pageIndex: 0, pageSize: 8, total: 8 }).hasNext, false);
  assert.deepEqual(pagerState({ pageIndex: 0, pageSize: 8, total: 0 }),
    { pageCount: 1, first: 0, last: 0, hasPrevious: false, hasNext: false });
});

test('a book keeps the same fallback cover', () => {
  assert.equal(bookCoverPalette('abc'), bookCoverPalette('abc'));
  assert.match(bookCoverPalette(), /^from-/);
});

test('a book without a cover always gets the same colors, and all colors are used', () => {
  assert.deepEqual(bookCoverColors('book-1'), bookCoverColors('book-1'));
  const seen = new Set(Array.from({ length: 200 }, (_, index) => bookCoverColors(`book-${index}`).backgroundColor));
  assert.equal(seen.size, 8);
  assert.ok(bookCoverColors().color);
});

test('a book without a cover gets the drawing made for its color', () => {
  const drawings = new Map();
  for (let index = 0; index < 200; index += 1) {
    const bookId = `book-${index}`;
    const { backgroundColor } = bookCoverColors(bookId);
    assert.match(bookCoverArt(bookId), /^url\("data:image\/svg\+xml,[^"\s]+"\)$/);
    assert.equal(drawings.get(backgroundColor) ?? bookCoverArt(bookId), bookCoverArt(bookId));
    drawings.set(backgroundColor, bookCoverArt(bookId));
  }
  assert.equal(new Set(drawings.values()).size, 8);
});
