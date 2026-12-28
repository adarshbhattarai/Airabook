// End to end: deleting a book in the UI removes everything linked to it.
// Media is written and deleted from several places (client uploads, onMediaUpload, Spring video clips,
// imports), so this checks the real Firebase triggers on the emulators, not mocks:
// the dialog lists what goes, then the album and its Assets Registry media, page media, video renders
// and movieJobs are deleted, the media bytes go back to the owner's quota exactly once, the Spring
// tombstone carries the My files source, and My files stops linking the deleted book.
// Spring itself is not running here: the deletion preview and the file list are mocked.
import { test, expect } from '@playwright/test';
import { mockPersonalWorkspaceAccess } from './helpers/personal-workspace.mjs';
import { deleteDoc, deleteObject, listDocIds, listObjects, readDoc, uploadObject, writeDoc } from './helpers/emulator-admin.mjs';

const email = process.env.PLAYWRIGHT_EMAIL || '';
const password = process.env.PLAYWRIGHT_PASSWORD || '';
const UID = process.env.PLAYWRIGHT_UID || 'DBSLzo0d4xSO6BC1aVC7X9bywEbr';

const signIn = async (page) => {
  await mockPersonalWorkspaceAccess(page);
  await page.goto('/login', { waitUntil: 'domcontentloaded' });
  await page.locator('input[type="email"], input[name="email"]').fill(email);
  await page.locator('input[type="password"], input[name="password"]').fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.waitForURL('**/dashboard', { timeout: 15_000 });
};

const eventually = async (check, message, timeout = 30_000) => {
  await expect.poll(check, { message, timeout, intervals: [250, 500, 1000] }).toBeTruthy();
};

test.describe('Deleting a book cleans up what is linked to it', () => {
  test.describe.configure({ mode: 'serial' });
  test.skip(process.env.PLAYWRIGHT_USE_EMULATOR !== 'true', 'Needs the Firebase emulators with Functions.');
  test.skip(!email || !password, 'Set PLAYWRIGHT_EMAIL and PLAYWRIGHT_PASSWORD to use the seeded emulator account.');
  test.setTimeout(120_000);

  const bookId = `pdf_e2e_delete_${Date.now().toString(36)}`;
  const title = 'Delete me e2e';
  const mediaA = `${UID}/${bookId}/c1/p1/media/image/a.jpg`;
  const mediaB = `${UID}/${bookId}/_album_/_album_/media/video/b.mp4`;
  const render = `renders/${bookId}/c1/p1/job1/out.mp4`;
  const movie = `renders/${bookId}/movies/mov1/out.mp4`;
  // Spring keeps every finished version of a movie until the user deletes it.
  const olderVersion = `renders/${bookId}/movies/mov1/ex_1/movie.mp4`;
  const narration = `${UID}/books/${bookId}/chapters/c1/pages/p1/narration/n1.mp3`;
  // Same uid, a book ID that only starts like this one: must survive the prefix delete.
  const neighbour = `${UID}/${bookId}x/c1/p1/media/image/keep.jpg`;
  // onMediaUpload charges the three /media/ uploads and onRenderFileSaved the clip and both versions of the movie.
  const renderBytes = 500 + 500 + 500;
  const chargedBytes = 1200 + 800 + 100 + renderBytes;
  let originalAccessible = [];
  let before = 0;

  test.beforeAll(async () => {
    const user = await readDoc(`users/${UID}`);
    const baseline = user?.quotaCounters?.storageBytesUsed || 0;
    originalAccessible = user?.accessibleBookIds || [];
    await writeDoc(`books/${bookId}`, {
      id: bookId, ownerId: UID, babyName: title, titleLower: title.toLowerCase(), members: {}, chapterCount: 0,
      source: { type: 'ACCOUNT_FILE', accountId: 'smoke-personal', fileId: 'file-src-e2e', fileName: 'delete-me.pdf', documentType: 'PDF' },
    });
    await writeDoc(`books/${bookId}/movieJobs/job1`, { status: 'COMPLETED' });
    await writeDoc(`books/${bookId}/movieJobs/job1/runs/run1`, { status: 'COMPLETED' });
    await writeDoc(`books/${bookId}/movies/mov1`, { status: 'CLIPS_READY' });
    await writeDoc(`books/${bookId}/movies/mov1/versions/ex_1`, { items: [] });
    await writeDoc(`books/${bookId}/movieBriefs/hash1`, { json: '{}' });
    await writeDoc(`books/${bookId}/bookDrafts/bd_1`, { status: 'CHAPTER_READY' });
    await writeDoc(`publications/book_${bookId}`, { kind: 'book', bookId, title });
    await writeDoc(`publications/book_${bookId}/versions/v1/parts/0001`, { html: '<p>Hi</p>' });
    await writeDoc(`users/${UID}`, {
      ...user,
      accessibleBookIds: [...originalAccessible, { bookId, title, isOwner: true, ownerId: UID, coverImage: null }],
    });
    await uploadObject(mediaA, Buffer.alloc(1200, 1), 'image/jpeg');
    await uploadObject(mediaB, Buffer.alloc(800, 2), 'video/mp4');
    await uploadObject(render, Buffer.alloc(500, 3), 'video/mp4');
    await uploadObject(movie, Buffer.alloc(500, 5), 'video/mp4');
    await uploadObject(olderVersion, Buffer.alloc(500, 7), 'video/mp4');
    await uploadObject(narration, Buffer.alloc(500, 6), 'audio/mpeg');
    await uploadObject(neighbour, Buffer.alloc(100, 4), 'image/jpeg');
    // onMediaUpload files the two media uploads into albums/{bookId} and charges their bytes.
    await eventually(async () => {
      const album = await readDoc(`albums/${bookId}`);
      return (album?.images || []).length === 1 && (album?.videos || []).length === 1;
    }, 'onMediaUpload should add both uploads to the book album');
    // onMediaUpload files the album before it charges the bytes, and the neighbour is charged separately:
    // wait for all charges so the baseline below is not a partial total.
    await eventually(async () => ((await readDoc(`users/${UID}`))?.quotaCounters?.storageBytesUsed || 0) === baseline + chargedBytes,
      'the triggers should charge the media uploads, the clip and both movie versions');
    before = baseline + chargedBytes;
  });

  test.afterAll(async () => {
    await deleteObject(neighbour).catch(() => {});
    await deleteDoc(`albums/${bookId}x`).catch(() => {});
    await deleteDoc(`bookDeletions/${bookId}`).catch(() => {});
    const user = await readDoc(`users/${UID}`).catch(() => null);
    if (user) {
      await writeDoc(`users/${UID}`, {
        ...user,
        accessibleBookIds: (user.accessibleBookIds || []).filter((entry) => entry?.bookId !== bookId),
        accessibleAlbums: (user.accessibleAlbums || []).filter((entry) => ![bookId, `${bookId}x`].includes(entry?.id)),
      }).catch(() => {});
    }
  });

  test('the dialog lists what goes, and confirming removes assets, media, clips and refunds storage once', async ({ page }) => {
    await page.route(`**/api/v1/books/${bookId}/deletion-preview`, (route) => route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ bookId, files: [
        { fileId: 'file-src-e2e', name: 'delete-me.pdf', action: 'DELETE', reason: null },
        { fileId: 'file-shared', name: 'shared.pdf', action: 'KEEP', reason: 'STILL_REFERENCED' },
      ] }),
    }));
    await signIn(page);
    await page.goto('/books', { waitUntil: 'domcontentloaded' });
    await page.getByTestId(`book-card-menu-${bookId}`).click();
    await page.getByTestId('book-card-delete').click();

    const dialog = page.getByTestId('book-delete-dialog');
    await expect(page.getByTestId('book-delete-preview-media')).toHaveText('1 photo and 1 video in its Assets Registry album');
    await expect(page.getByTestId('book-delete-preview-file-deleted')).toContainText('delete-me.pdf from My files');
    await expect(page.getByTestId('book-delete-preview-file-kept')).toContainText('shared.pdf, because a chat or another page still uses it');
    await page.getByTestId('book-delete-confirm').click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByTestId(`book-card-menu-${bookId}`)).toHaveCount(0);

    await eventually(async () => (await readDoc(`bookDeletions/${bookId}`))?.storageRelease?.applied === true,
      'onBookDeleted should record and apply the storage refund');
    const tombstone = await readDoc(`bookDeletions/${bookId}`);
    expect(tombstone.status).toBe('PENDING');
    expect(tombstone.source).toEqual({ type: 'ACCOUNT_FILE', accountId: 'smoke-personal', fileId: 'file-src-e2e' });
    expect(tombstone.storageRelease).toEqual({ ownerId: UID, bytes: 2000, applied: true });
    expect(tombstone.leaseUntil).toBeTruthy();

    expect(await readDoc(`books/${bookId}`)).toBeNull();
    expect(await readDoc(`albums/${bookId}`)).toBeNull();
    expect(await readDoc(`publications/book_${bookId}`)).toBeNull();
    expect(await listDocIds(`publications/book_${bookId}/versions/v1/parts`)).toEqual([]);
    expect(await listObjects(`${UID}/${bookId}/`)).toEqual([]);
    expect(await listObjects(`${UID}/books/${bookId}/`)).toEqual([]);
    expect(await listObjects(`renders/${bookId}/`)).toEqual([]);
    expect(await listObjects(`${UID}/${bookId}x/`)).toEqual([neighbour]);
    // Leftover subcollections go last.
    await eventually(async () => (await listDocIds(`books/${bookId}/movieJobs`)).length === 0
      && (await listDocIds(`books/${bookId}/movieJobs/job1/runs`)).length === 0, 'movieJobs and runs should be deleted');
    await eventually(async () => (await listDocIds(`books/${bookId}/movies`)).length === 0
      && (await listDocIds(`books/${bookId}/movies/mov1/versions`)).length === 0
      && (await listDocIds(`books/${bookId}/movieBriefs`)).length === 0, 'movies, their versions and briefs should be deleted');
    await eventually(async () => (await listDocIds(`books/${bookId}/bookDrafts`)).length === 0,
      'outlines and chapters that Aira was writing should be deleted');

    // Exactly the two media uploads, the clip and both movie versions come back, and nothing is refunded a second time.
    await eventually(async () => (await readDoc(`users/${UID}`)).quotaCounters.storageBytesUsed <= before - 2000 - renderBytes,
      'onRenderFileDeleted should give back the clip and both movie versions');
    await page.waitForTimeout(3_000);
    const user = await readDoc(`users/${UID}`);
    expect(user.quotaCounters.storageBytesUsed).toBe(before - 2000 - renderBytes);
    expect((user.accessibleBookIds || []).some((entry) => entry?.bookId === bookId)).toBe(false);
    expect((user.accessibleAlbums || []).some((entry) => entry?.id === bookId)).toBe(false);
  });

  test('My files stops linking the deleted book', async ({ page }) => {
    await page.route(/\/api\/v1\/accounts\/smoke-personal\/files(?:\?.*)?$/, (route) => route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([{
        id: 'file-shared', name: 'shared.pdf', documentType: 'PDF', mimeType: 'application/pdf', sizeBytes: 2048,
        status: 'READY', scope: 'library', canDelete: true, references: [], createdAt: '2026-12-19T09:00:00Z',
        // Spring marks the deleted book's import FAILED / BOOK_DELETED; the link must not show.
        books: [{ bookId, title, status: 'FAILED', completedPages: 3, totalPages: 3 }],
      }]),
    }));
    await signIn(page);
    await page.goto('/files');
    const row = page.getByRole('row').filter({ hasText: 'shared.pdf' });
    await expect(row).toBeVisible();
    await expect(row.getByTestId('file-book-link')).toHaveCount(0);
    await expect(row).not.toContainText(title);
  });
});
