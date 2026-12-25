import assert from 'node:assert/strict';
import test from 'node:test';
import { albumMedia } from './albumMedia.js';

test('photos come before videos, and an added photo does not change the key of anything else', () => {
  const album = { images: [{ url: 'a', storagePath: 'p/a' }], videos: [{ url: 'v', storagePath: 'p/v' }] };
  const before = albumMedia(album);
  const after = albumMedia({ ...album, images: [...album.images, { url: 'b', storagePath: 'p/b' }] });
  assert.deepEqual(after.map((item) => item.storagePath), ['p/a', 'p/b', 'p/v']);
  assert.equal(after[2].key, before[1].key);
});

test('plain links are kept without a storage path, empty entries are dropped and repeats stay apart', () => {
  const media = albumMedia({ images: ['x', 'x', null, { storagePath: 'p' }] }, (url) => url && `local/${url}`);
  assert.deepEqual(media.map((item) => [item.url, item.storagePath]), [['local/x', null], ['local/x', null]]);
  assert.notEqual(media[0].key, media[1].key);
  assert.deepEqual(albumMedia(null), []);
});
