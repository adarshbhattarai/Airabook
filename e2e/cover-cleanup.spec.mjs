// Deleting an album or a book on the emulators (Functions required) removes the owner's own files for it: uploaded
// cover, photos, videos, narration, music and clips. Files of other accounts, and covers used elsewhere, stay.
// Everything here belongs to accounts made for this file, never to the seeded one.
import { test, expect } from '@playwright/test';
import {
  createAuthUser, deleteAuthUser, deleteDoc, deleteObject, emulatorBucket, listObjects, readDoc, uploadObject, writeDoc,
} from './helpers/emulator-admin.mjs';

const run = Date.now().toString(36);
const OWNER = `cleanup-owner-${run}`;
const COAUTHOR = `cleanup-coauthor-${run}`;
const OTHER = `cleanup-other-${run}`;
const password = 'CleanupDemo2026';
const link = (path) => `http://127.0.0.1:9199/v0/b/${emulatorBucket}/o/${encodeURIComponent(path)}?alt=media`;
const exists = async (path) => (await listObjects(path)).includes(path);
const put = async (path, type = 'image/png') => { await uploadObject(path, Buffer.alloc(100, 1), type); return path; };
const used = async (uid) => (await readDoc(`users/${uid}`))?.quotaCounters?.storageBytesUsed || 0;
const until = (check, message) => expect.poll(check, { message, timeout: 30_000, intervals: [250, 500, 1000] }).toBeTruthy();

test.describe('Deleting an album or a book cleans up its own files', () => {
  test.describe.configure({ mode: 'serial' });
  test.skip(process.env.PLAYWRIGHT_USE_EMULATOR !== 'true', 'Needs the Firebase emulators with Functions.');
  test.setTimeout(120_000);
  let token;
  const docs = [];
  const save = async (path, data) => { docs.push(path); await writeDoc(path, data); };

  const deleteAlbum = async (bookId) => {
    const response = await fetch('http://127.0.0.1:5001/demo-project/us-central1/deleteAlbumAssets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ data: { bookId } }),
    });
    expect((await response.json()).result).toMatchObject({ success: true, deletedAlbum: true });
    expect(await readDoc(`albums/${bookId}`)).toBeNull();
  };
  const deleteBook = async (bookId) => {
    await deleteDoc(`books/${bookId}`);
    docs.push(`bookDeletions/${bookId}`);
    // The trigger sums up the deletion last, so wait for the tombstone and then for the files to settle.
    await until(async () => !!(await readDoc(`bookDeletions/${bookId}`)), 'the book cleanup should run');
  };
  const album = (cover, ownerId = OWNER) => ({
    name: 'Album', type: 'custom', coverImage: cover ? link(cover) : null, images: [], videos: [], mediaCount: 0,
    accessPermission: { ownerId, accessType: 'private', sharedWith: [] },
  });
  const book = (cover, members = { [OWNER]: 'Owner' }) => ({
    ownerId: OWNER, babyName: 'Book', titleLower: 'book', members, chapterCount: 0, coverImageUrl: cover ? link(cover) : null,
  });

  test.beforeAll(async () => {
    for (const uid of [OWNER, COAUTHOR, OTHER]) {
      await createAuthUser({ uid, email: `${uid}@airabook.dev`, password });
      await save(`users/${uid}`, { uid, accessibleBookIds: [], accessibleAlbums: [], billing: { planTier: 'creator' }, quotaCounters: { storageBytesUsed: 0 } });
    }
    const response = await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: `${OWNER}@airabook.dev`, password, returnSecureToken: true }),
    });
    token = (await response.json()).idToken;
  });

  test.afterAll(async () => {
    for (const uid of [OWNER, COAUTHOR, OTHER]) {
      for (const path of await listObjects(`${uid}/`)) await deleteObject(path);
      await deleteAuthUser(uid);
    }
    for (const path of docs) await deleteDoc(path);
  });

  test('an album goes with its cover, photos and videos', async () => {
    const id = `album-own-${run}`;
    const cover = await put(`${OWNER}/covers/${id}.png`);
    await save(`albums/${id}`, album(cover));
    const before = await used(OWNER);
    await put(`${OWNER}/${id}/_album_/_album_/media/image/1.png`);
    await put(`${OWNER}/${id}/_album_/_album_/media/video/1.mp4`, 'video/mp4');
    await until(async () => (await used(OWNER)) === before + 200, 'the uploads should be charged');
    await deleteAlbum(id);
    expect(await exists(cover)).toBe(false);
    expect(await listObjects(`${OWNER}/${id}/`)).toEqual([]);
    await until(async () => (await used(OWNER)) === before, 'the storage should be given back, without the free cover');
  });

  test('an album keeps a cover of another account, or one used elsewhere', async () => {
    const theirs = await put(`${OTHER}/covers/theirs.png`);
    await save(`albums/album-a-${run}`, album(theirs));
    await deleteAlbum(`album-a-${run}`);
    expect(await exists(theirs)).toBe(true);

    const shared = await put(`${OWNER}/covers/shared.png`);
    await save(`albums/album-b-${run}`, album(shared));
    await save(`albums/album-c-${run}`, album(shared));
    await deleteAlbum(`album-b-${run}`);
    expect(await exists(shared)).toBe(true);
    await deleteAlbum(`album-c-${run}`);
    expect(await exists(shared)).toBe(false);
  });

  test('a book written with a co-author goes with its cover and every kind of media', async () => {
    const id = `book-own-${run}`;
    const cover = await put(`${OWNER}/covers/${id}.png`);
    await save(`books/${id}`, book(cover, { [OWNER]: 'Owner', [COAUTHOR]: 'Co-author' }));
    const files = [
      await put(`${OWNER}/${id}/c1/p1/media/image/1.png`),
      await put(`${COAUTHOR}/${id}/c1/p1/media/video/1.mp4`, 'video/mp4'),
      await put(`${OWNER}/${id}/_album_/_album_/media/image/2.png`),
      await put(`${OWNER}/books/${id}/chapters/c1/pages/p1/narration/1.mp3`, 'audio/mpeg'),
      await put(`${COAUTHOR}/books/${id}/chapters/c1/pages/p1/music/1.mp3`, 'audio/mpeg'),
      await put(`renders/${id}/c1/p1/job1/out.mp4`, 'video/mp4'),
    ];
    docs.push(`albums/${id}`);
    await until(async () => {
      const made = await readDoc(`albums/${id}`);
      return (made?.images || []).length === 2 && (made?.videos || []).length === 1;
    }, 'the uploads should be in the album');
    await deleteBook(id);
    for (const path of [cover, ...files]) await until(async () => !(await exists(path)), `${path} should be deleted`);
    expect(await readDoc(`albums/${id}`)).toBeNull();
  });

  test('a book keeps a cover of another account, or one used elsewhere', async () => {
    const theirs = await put(`${OTHER}/covers/theirs-2.png`);
    const shared = await put(`${OWNER}/covers/shared-2.png`);
    await save(`books/book-c-${run}`, book(shared));
    for (const [id, cover] of [[`book-a-${run}`, theirs], [`book-b-${run}`, shared]]) {
      const own = await put(`${OWNER}/${id}/c1/p1/media/image/1.png`);
      await save(`books/${id}`, book(cover));
      docs.push(`albums/${id}`);
      await until(async () => (await readDoc(`albums/${id}`))?.images?.length === 1, 'the upload should be in the album');
      await deleteBook(id);
      await until(async () => !(await exists(own)), 'its own photo should be deleted');
      await new Promise((done) => { setTimeout(done, 4_000); });
      expect(await exists(cover)).toBe(true);
    }
    await deleteBook(`book-c-${run}`);
    await until(async () => !(await exists(shared)), 'the last book that used the cover should take it along');
  });

  test('a book leaves an album of another account alone', async () => {
    const id = `album-other-${run}`;
    const photo = await put(`${OTHER}/${id}/_album_/_album_/media/image/1.png`);
    await until(async () => (await readDoc(`albums/${id}`))?.images?.length === 1, 'the upload should make the album');
    docs.push(`albums/${id}`);
    const before = await readDoc(`albums/${id}`);
    expect(before.accessPermission.ownerId).toBe(OTHER);
    await save(`books/${id}`, book(null));
    const own = await put(`${OWNER}/books/${id}/chapters/c1/pages/p1/narration/1.mp3`, 'audio/mpeg');
    await deleteBook(id);
    await until(async () => !(await exists(own)), 'the book cleanup should reach Storage');
    await new Promise((done) => { setTimeout(done, 4_000); });
    expect(await exists(photo)).toBe(true);
    expect(await readDoc(`albums/${id}`)).toEqual(before);
  });
});
