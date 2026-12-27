import assert from 'node:assert/strict';
import test from 'node:test';
import { compareOrder, isBlocksEmpty, mergePersistedAndTempPagesNow, upsertPageById, upsertPageSummaryById } from './bookPages.js';

const ids = (pages) => pages.map(({ id }) => id);

test('page order compares numbers inside the order and puts missing orders first', () => {
  assert.deepEqual(['b', 'a10', null, 'a2'].sort(compareOrder), [null, 'a2', 'a10', 'b']);
});

test('a page is updated in place or added, and the list stays in order', () => {
  const pages = [{ id: 'p1', order: 'a', note: 'one' }, { id: 'p3', order: 'c' }];
  assert.deepEqual(ids(upsertPageById(pages, { id: 'p2', order: 'b' })), ['p1', 'p2', 'p3']);
  assert.deepEqual(upsertPageById(pages, { id: 'p1', order: 'd' }), [{ id: 'p3', order: 'c' }, { id: 'p1', order: 'd', note: 'one' }]);
  assert.deepEqual(ids(upsertPageById(pages, null)), ['p1', 'p3']);
  assert.deepEqual(upsertPageSummaryById([{ pageId: 'p2', order: 'b' }], { pageId: 'p1', order: 'a' }).map(({ pageId }) => pageId), ['p1', 'p2']);
});

test('unsaved pages of this chapter survive a refresh until their saved copy arrives', () => {
  const saved = [{ id: 'p1', order: 'a' }];
  const temp = { id: 'temp_1', order: 'b', chapterId: 'c1' };
  assert.deepEqual(ids(mergePersistedAndTempPagesNow(saved, [...saved, temp], 'c1')), ['p1', 'temp_1']);
  assert.deepEqual(ids(mergePersistedAndTempPagesNow(saved, [temp], 'c2')), ['p1']);
  assert.deepEqual(ids(mergePersistedAndTempPagesNow([...saved, { id: 'p2', order: 'b' }], [temp], 'c1')), ['p1', 'p2']);
});

test('a page is empty only without words, pictures and videos', () => {
  assert.equal(isBlocksEmpty([]), true);
  assert.equal(isBlocksEmpty([{ type: 'paragraph', content: [{ text: '  ' }] }]), true);
  assert.equal(isBlocksEmpty([{ type: 'paragraph', content: [{ text: 'Hi' }] }]), false);
  assert.equal(isBlocksEmpty([{ type: 'image' }]), false);
});
