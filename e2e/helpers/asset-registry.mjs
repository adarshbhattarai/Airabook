import { test, expect } from '@playwright/test';
import { mockPersonalWorkspaceAccess } from './personal-workspace.mjs';
import {
  createAuthUser, deleteAuthUser, deleteDoc, deleteObject, emulatorBucket, listDocIds, listObjects, readDoc, uploadObject, writeDoc,
} from './emulator-admin.mjs';

// The Asset Registry on the Firebase emulators, with the real album functions, rules and Storage triggers.
export const uid = 'asset-registry-user';
export const otherUid = 'asset-registry-other';
export const account = { email: 'asset-registry@airabook.dev', password: 'AssetRegistry2026' };
export const ids = { mixed: 'assets-mixed', empty: 'assets-empty', book: 'assets-book', shared: 'assets-shared', coauthor: 'assets-coauthor', reader: 'assets-reader',
  uploads: 'assets-uploads', refused: 'assets-refused', cover: 'assets-cover' };
export const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
export const image = (name) => ({ name, mimeType: 'image/png', buffer: png });

export const objectUrl = (path) => `http://127.0.0.1:9199/v0/b/${emulatorBucket}/o/${encodeURIComponent(path)}?alt=media`;
export const mediaPath = (albumId, type, name, owner = uid) => `${owner}/${albumId}/_album_/_album_/media/${type}/${name}`;
export const media = (albumId, type, name, owner) => {
  const storagePath = mediaPath(albumId, type, name, owner);
  return { url: objectUrl(storagePath), storagePath, name };
};
export const albumDoc = (name, extra = {}) => ({
  name, type: 'custom', bookId: null, coverImage: null, images: [], videos: [], mediaCount: 0,
  accessPermission: { ownerId: uid, accessType: 'private', sharedWith: [] }, ...extra,
});
export const bookDoc = (title, extra = {}) => ({ title, babyName: title, ownerId: uid, members: { [uid]: 'Owner' }, isPublic: false, ...extra });
export const summary = (id, name, mediaCount = 0, extra = {}) => ({ id, name, type: 'custom', coverImage: null, mediaCount, ...extra });

export const seedUser = (accessibleAlbums, planTier = 'creator') => writeDoc(`users/${uid}`, {
  uid, email: account.email, displayName: 'Asset Tester', accessibleBookIds: [], accessibleAlbums,
  billing: { planTier, planLabel: planTier, creditBalance: 150 },
  quotaCounters: { storageBytesUsed: 0 },
});
export const seedMixed = async () => {
  const images = ['one.png', 'two.png'].map((name) => media(ids.mixed, 'image', name));
  const videos = [media(ids.mixed, 'video', 'clip.mp4')];
  await Promise.all([
    ...images.map((item) => uploadObject(item.storagePath, png, 'image/png')),
    ...videos.map((item) => uploadObject(item.storagePath, Buffer.from('not a real video'), 'video/mp4')),
  ]);
  await writeDoc(`albums/${ids.mixed}`, albumDoc('Coast photos', { images, videos, mediaCount: 3, coverImage: images[0].url }));
};
export const allAlbums = () => [
  summary(ids.mixed, 'Coast photos', 3, { coverImage: objectUrl(mediaPath(ids.mixed, 'image', 'one.png')) }),
  summary(ids.empty, 'Empty shelf'), summary(ids.book, 'Tides book', 1, { type: 'book' }),
];

export const signIn = async (page) => {
  await mockPersonalWorkspaceAccess(page);
  await page.goto('/login', { waitUntil: 'domcontentloaded' });
  await page.locator('input[type="email"], input[name="email"]').fill(account.email);
  await page.locator('input[type="password"], input[name="password"]').fill(account.password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.waitForURL('**/dashboard', { timeout: 15_000 });
};
export const toast = (page, text) => page.getByText(text, { exact: true }).first();
export const listHeading = (page) => page.getByRole('heading', { name: 'Asset registry' });
export const albumTitle = (page, name) => page.getByRole('heading', { name, exact: true });
/** The smallest box that holds both the album's name and its menu button. */
export const albumCard = (page, name) => page.locator('div').filter({ has: albumTitle(page, name) }).filter({ has: page.getByRole('button') }).last();
export const openAlbumMenu = (page, name) => albumCard(page, name).getByRole('button').first().click();
export const menuItem = (page, name) => page.locator('button, [role="menuitem"]').filter({ hasText: new RegExp(`^\\s*${name}\\s*$`) });
export const thumbnails = (page, kind) => (kind === 'image' ? page.locator('img[alt^="Image "]') : page.locator('main video, #root video'));
/** The tile around one thumbnail, with its delete button. */
export const tile = (page, thumbnail) => page.locator('div').filter({ has: thumbnail }).last();
export const mediaInput = (page) => page.locator('input[type="file"][multiple]');

export const openAlbum = async (page, id, name) => {
  await page.goto(`/media/album/${id}`);
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
};

/** Removes this account's albums, books and files. Deleting a book also cleans up its album later, so tests do not share book ids. */
export const cleanUp = async () => {
  const created = [];
  for (const id of await listDocIds('albums')) {
    if ((await readDoc(`albums/${id}`))?.accessPermission?.ownerId === uid) created.push(id);
  }
  await Promise.all([...new Set([...created, ...Object.values(ids)])].map((id) => deleteDoc(`albums/${id}`)));
  await Promise.all(Object.values(ids).map((id) => deleteDoc(`books/${id}`)));
  await Promise.all([uid, otherUid].map(async (owner) => Promise.all((await listObjects(`${owner}/`)).map(deleteObject))));
};

/** A fresh account and album list for every test in the current describe block. */
export const useAssetAccount = () => {
  test.beforeAll(async () => {
    await deleteAuthUser(uid).catch(() => {});
    await createAuthUser({ uid, ...account });
  });
  test.beforeEach(async () => {
    await cleanUp();
    await seedUser(allAlbums());
    await writeDoc(`albums/${ids.empty}`, albumDoc('Empty shelf'));
  });
  test.afterAll(async () => {
    await cleanUp();
    await deleteAuthUser(uid);
    await deleteDoc(`users/${uid}`);
  });
};
