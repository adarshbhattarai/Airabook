import test from 'node:test';
import assert from 'node:assert/strict';
import { bookPath } from './bookPath.js';

test('a book opens at its chapter and page when they are known', () => {
  assert.equal(bookPath('b1'), '/book/b1');
  assert.equal(bookPath('b1', 'c1'), '/book/b1?chapter=c1');
  assert.equal(bookPath('b1', 'c1', 'p1'), '/book/b1?chapter=c1&page=p1');
  assert.equal(bookPath('b1', null, 'p1'), '/book/b1');
});
