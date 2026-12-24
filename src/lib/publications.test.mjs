import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clampPage, defaultKind, publicationLength, publicationPath } from './publications.js';

test('lengths read naturally for books and movies', () => {
  assert.equal(publicationLength('book', 1), '1 page');
  assert.equal(publicationLength('book', 24), '24 pages');
  assert.equal(publicationLength('movie', 6), '6 clips');
  assert.equal(publicationLength('movie', undefined), '0 clips');
});

test('links escape the publication ID', () => {
  assert.equal(publicationPath('book_a b'), '/p/book_a%20b');
});

test('a page number from the address stays inside the book', () => {
  assert.equal(clampPage('3', 10), 3);
  assert.equal(clampPage('99', 10), 10);
  assert.equal(clampPage('-2', 10), 1);
  assert.equal(clampPage('abc', 10), 1);
  assert.equal(clampPage(null, 0), 1);
});

test('the dialog starts on what is public, then on a finished movie', () => {
  const live = { id: 'x' };
  assert.equal(defaultKind({ book: { parts: 3, published: live }, movie: { parts: 2, published: null } }), 'book');
  assert.equal(defaultKind({ book: { parts: 3, published: live }, movie: { parts: 2, published: live } }), 'movie');
  assert.equal(defaultKind({ book: { parts: 3, published: null }, movie: { parts: 2, published: null } }), 'movie');
  assert.equal(defaultKind({ book: { parts: 3, published: null }, movie: { parts: 0, published: null } }), 'book');
  assert.equal(defaultKind(undefined), 'book');
});
