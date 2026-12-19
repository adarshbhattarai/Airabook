import test from 'node:test';
import assert from 'node:assert/strict';
import { bookProgressLabel, linkedBooks } from './fileBooks.js';

const accessible = [{ bookId: 'pdf_a', title: 'Bichar Bigyan', coverImage: 'https://example.test/c.jpg' }, { bookId: 'book-9', title: 'Notes' }];

test('links finished imports to books the user can open, with their current titles', () => {
  const books = linkedBooks({ books: [
    { bookId: 'pdf_a', title: 'Old title', status: 'COMPLETED' },
    { bookId: 'book-9', title: null, status: 'COMPLETED' },
  ] }, accessible);
  assert.deepEqual(books.map((book) => [book.bookId, book.title, book.canOpen]),
    [['pdf_a', 'Bichar Bigyan', true], ['book-9', 'Notes', true]]);
  assert.equal(books[0].coverImage, 'https://example.test/c.jpg');
  assert.equal(books[1].coverImage, null);
});

test('hides a finished import whose book was deleted or is no longer shared', () => {
  assert.deepEqual(linkedBooks({ books: [{ bookId: 'pdf_gone', title: 'Gone', status: 'COMPLETED' }] }, accessible), []);
});

test('shows a running import even before its book appears in the list', () => {
  const [book] = linkedBooks({ books: [{ bookId: 'pdf_new', title: 'New book', status: 'WRITING', completedPages: 3, totalPages: 25 }] }, accessible);
  assert.equal(book.canOpen, false);
  assert.equal(book.title, 'New book');
  assert.equal(bookProgressLabel(book), 'Creating book · 3/25 pages');
});

test('handles files without book data', () => {
  assert.deepEqual(linkedBooks({}, accessible), []);
  assert.deepEqual(linkedBooks(null), []);
});
