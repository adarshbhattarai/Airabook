// End to end on the emulators, with the real functions and security rules: publish a book and its movie
// from the book header, find them in the public tabs of Books and Movies, open them signed out, update, make
// private, and delete the book. Spring is not running, so its calls are mocked.
import { test, expect } from '@playwright/test';
import { mockPersonalWorkspaceAccess } from './helpers/personal-workspace.mjs';
import { deleteDoc, emulatorBucket, listDocIds, readDoc, uploadObject, writeDoc } from './helpers/emulator-admin.mjs';

const email = process.env.PLAYWRIGHT_EMAIL || '';
const password = process.env.PLAYWRIGHT_PASSWORD || '';
const UID = process.env.PLAYWRIGHT_UID || 'DBSLzo0d4xSO6BC1aVC7X9bywEbr';
const firestoreUrl = `http://${process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080'}/v1/projects/demo-project/databases/(default)/documents`;

const bookId = `e2e_publish_${Date.now().toString(36)}`;
const strangerBookId = `${bookId}_stranger`;
const title = 'How tides work';
const clipPath = `renders/${bookId}/c1/p1/job1/run1/out.mp4`;

const signIn = async (page) => {
  await mockPersonalWorkspaceAccess(page);
  await page.goto('/login', { waitUntil: 'domcontentloaded' });
  await page.locator('input[type="email"], input[name="email"]').fill(email);
  await page.locator('input[type="password"], input[name="password"]').fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.waitForURL('**/dashboard', { timeout: 15_000 });
};

const openPublish = async (page, id = bookId) => {
  await page.goto(`/book/${id}`, { waitUntil: 'domcontentloaded' });
  await page.getByTestId('book-publish-button').click();
  await expect(page.getByTestId('publish-kind-book')).toBeVisible();
};

const idToken = async () => {
  const response = await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake-api-key', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, returnSecureToken: true }),
  });
  return (await response.json()).idToken;
};

const callFunction = async (name, data, token) => {
  const response = await fetch(`http://127.0.0.1:5001/demo-project/us-central1/${name}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: JSON.stringify({ data }),
  });
  return response.json();
};

test.describe('Publishing books and movies', () => {
  test.describe.configure({ mode: 'serial' });
  test.skip(process.env.PLAYWRIGHT_USE_EMULATOR !== 'true', 'Needs the Firebase emulators with Functions.');
  test.skip(!email || !password, 'Set PLAYWRIGHT_EMAIL and PLAYWRIGHT_PASSWORD to use the seeded emulator account.');
  test.setTimeout(90_000);

  test.beforeAll(async () => {
    await writeDoc(`books/${bookId}`, {
      ownerId: UID, babyName: title, members: { [UID]: 'Owner', 'secret-coauthor': 'Co-author' }, isPublic: false,
      layoutMode: 'standard', chapterCount: 2, updatedAt: new Date(), source: { type: 'ACCOUNT_FILE', fileId: 'secret-file' },
    });
    await writeDoc(`books/${bookId}/chapters/c1`, { title: 'The Moon pulls', order: 'a', pagesSummary: [{ pageId: 'p1', order: 'a', shortNote: 'Gravity' }] });
    await writeDoc(`books/${bookId}/chapters/c2`, { title: 'The Sun helps', order: 'b', pagesSummary: [] });
    await writeDoc(`books/${bookId}/chapters/c1/pages/p1`, {
      order: 'a', pageName: 'Gravity', note: '<p>The Moon pulls the sea.</p><img src="x" onerror="window.__hacked=1"><script>window.__hacked=1</script>',
    });
    await writeDoc(`books/${bookId}/chapters/c1/pages/p2`, { order: 'b', pageName: 'Empty', note: '<p></p>' });
    await writeDoc(`books/${bookId}/chapters/c2/pages/p3`, { order: 'a', pageName: 'Spring tides', note: '<p>Twice a month they line up.</p>' });
    await writeDoc(`books/${bookId}/movieJobs/job1`, {
      pageId: 'p1', status: 'COMPLETED', storagePath: clipPath, previewUrl: 'https://signed.example/expires-soon', updatedAt: '2026-12-01T00:00:00Z',
    });
    await writeDoc(`books/${bookId}/movieJobs/job2`, { pageId: 'p3', status: 'FAILED', previewUrl: null, updatedAt: '2026-12-01T00:00:00Z' });
    await uploadObject(clipPath, Buffer.alloc(64, 1), 'video/mp4');
    await writeDoc(`books/${strangerBookId}`, { ownerId: 'someone-else', babyName: 'Not mine', members: { [UID]: 'Co-author' } });
    await writeDoc(`books/${strangerBookId}/chapters/c1`, { title: 'One', order: 'a' });
    await writeDoc(`books/${strangerBookId}/chapters/c1/pages/p1`, { order: 'a', note: '<p>Private</p>' });
  });

  test.afterAll(async () => {
    for (const id of [bookId, strangerBookId]) await deleteDoc(`books/${id}`).catch(() => {});
  });

  test('a published book shows in Public books and opens without an account', async ({ page, browser }) => {
    await signIn(page);
    await openPublish(page);
    await expect(page.getByTestId('publish-kind-movie')).toBeChecked();
    await expect(page.getByTestId('publish-dialog')).toContainText('1 finished clip, played in order');
    await expect(page.getByTestId('publish-dialog')).toContainText('2 pages in 2 chapters');
    await page.getByTestId('publish-kind-book').check();
    await page.getByTestId('publish-description').fill('Why the sea rises and falls.');
    await page.getByTestId('publish-confirm').click();
    await expect(page.getByTestId('publish-dialog')).toHaveCount(0);
    await expect(page.getByTestId('book-publish-button')).toHaveText('Published');

    // The public copy holds nothing private.
    const published = await readDoc(`publications/book_${bookId}`);
    expect(Object.keys(published).sort()).toEqual([
      'authorName', 'bookId', 'contents', 'coverUrl', 'description', 'kind', 'partCount', 'publishedAt', 'title', 'updatedAt', 'versionId',
    ]);
    expect(JSON.stringify(published)).not.toContain('secret');

    await page.goto('/books', { waitUntil: 'domcontentloaded' });
    await page.getByTestId('library-tab-public').click();
    await expect(page).toHaveURL(/\/books\?tab=public$/);
    const card = page.getByTestId(`publication-card-book_${bookId}`);
    await expect(card).toContainText(title);
    await expect(card).toContainText('2 pages');
    await expect(page.getByTestId(`publication-card-movie_${bookId}`)).toHaveCount(0);

    const visitor = await browser.newContext();
    try {
      const reader = await visitor.newPage();
      await reader.goto(new URL(`/p/book_${bookId}`, page.url()).toString(), { waitUntil: 'domcontentloaded' });
      await expect(reader.getByRole('heading', { name: title })).toBeVisible();
      await expect(reader.getByTestId('publication-reader')).toContainText('The Moon pulls the sea.');
      await reader.getByRole('button', { name: 'Next' }).click();
      await expect(reader.getByTestId('publication-reader')).toContainText('Twice a month they line up.');
      await expect(reader.getByText('Page 2 of 2')).toBeVisible();
      expect(await reader.evaluate(() => window.__hacked)).toBeUndefined();
    } finally {
      await visitor.close();
    }
  });

  test('the dashboard has no published list, before or during a chat', async ({ page }) => {
    await page.route('**/api/v1/**', (route) => route.fulfill({ status: 500, body: '' }));
    await signIn(page);
    await expect(page.getByRole('textbox', { name: 'Message Aira' })).toBeInViewport();
    await expect(page.getByText('Made with Airabook')).toHaveCount(0);
    await page.getByRole('textbox', { name: 'Message Aira' }).fill('Write me a story');
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(page.getByText('Write me a story')).toBeVisible();
    await expect(page.locator('[data-testid^="publication-card-"]')).toHaveCount(0);
    await expect(page.getByRole('textbox', { name: 'Message Aira' })).toBeInViewport();
  });

  test('a movie publishes its finished clips with a link that does not expire', async ({ page }) => {
    await signIn(page);
    await openPublish(page);
    await page.getByTestId('publish-kind-movie').check();
    await page.getByTestId('publish-confirm').click();
    await expect(page.getByTestId('publish-dialog')).toHaveCount(0);

    const { versionId, partCount } = await readDoc(`publications/movie_${bookId}`);
    expect(partCount).toBe(1);
    const clip = await readDoc(`publications/movie_${bookId}/versions/${versionId}/parts/0001`);
    expect(clip.url).toContain(`/v0/b/${emulatorBucket}/o/${encodeURIComponent(clipPath)}?alt=media`);
    expect((await fetch(clip.url)).status).toBe(200);

    await page.goto('/movies', { waitUntil: 'domcontentloaded' });
    await page.getByTestId('library-tab-public').click();
    await expect(page.getByTestId(`publication-card-movie_${bookId}`)).toBeVisible();
    await expect(page.getByTestId(`publication-card-book_${bookId}`)).toHaveCount(0);
    await page.getByTestId(`publication-card-movie_${bookId}`).click();
    await expect(page.getByRole('button', { name: 'Play movie' })).toBeEnabled();
    await page.getByRole('link', { name: 'Public movies' }).click();
    await expect(page).toHaveURL(/\/movies\?tab=public$/);
  });

  test('edits stay private until an update, which replaces the old copy', async ({ page, browser }) => {
    const before = await readDoc(`publications/book_${bookId}`);
    const pagePath = `books/${bookId}/chapters/c2/pages/p3`;
    await writeDoc(pagePath, { ...(await readDoc(pagePath)), note: '<p>Edited later.</p>' });
    const part = (version) => readDoc(`publications/book_${bookId}/versions/${version}/parts/0002`);
    expect((await part(before.versionId)).html).toContain('Twice a month');

    await signIn(page);

    // Someone has page 2 of the old version open. Their page 1 is first asked for after the update.
    const visitor = await browser.newContext();
    const reader = await visitor.newPage();
    await reader.goto(new URL(`/p/book_${bookId}?page=2`, page.url()).toString(), { waitUntil: 'domcontentloaded' });
    await expect(reader.getByTestId('publication-reader')).toContainText('Twice a month they line up.');

    await openPublish(page);
    await page.getByTestId('publish-kind-book').check();
    await expect(page.getByTestId('publish-description')).toHaveValue('Why the sea rises and falls.');
    await expect(page.getByTestId('publish-confirm')).toHaveText('Update');
    await page.getByTestId('publish-confirm').click();
    await expect(page.getByTestId('publish-dialog')).toHaveCount(0);

    const after = await readDoc(`publications/book_${bookId}`);
    expect((await part(after.versionId)).html).toContain('Edited later.');
    expect(after.publishedAt).toBe(before.publishedAt);
    expect(await part(before.versionId)).toBeNull();

    await reader.getByRole('button', { name: 'Previous' }).click();
    await expect(reader.getByTestId('publication-reader')).toContainText('The Moon pulls the sea.');
    await reader.getByRole('button', { name: 'Next' }).click();
    await expect(reader.getByTestId('publication-reader')).toContainText('Edited later.');
    await visitor.close();
  });

  test('only the owner can publish, and nobody can write a publication directly', async () => {
    const token = await idToken();
    expect((await callFunction('publishToDashboard', { bookId: strangerBookId, kind: 'book' }, token)).error.status).toBe('PERMISSION_DENIED');
    expect((await callFunction('unpublishFromDashboard', { bookId: strangerBookId, kind: 'book' }, token)).error.status).toBe('PERMISSION_DENIED');
    expect((await callFunction('publishToDashboard', { bookId, kind: 'book' })).error.status).toBe('UNAUTHENTICATED');
    expect(await readDoc(`publications/book_${strangerBookId}`)).toBeNull();

    const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };
    const write = await fetch(`${firestoreUrl}/publications/book_${bookId}?updateMask.fieldPaths=title`, {
      method: 'PATCH', headers, body: JSON.stringify({ fields: { title: { stringValue: 'Hijacked' } } }),
    });
    expect(write.status).toBe(403);

    const list = (limit, auth) => fetch(`${firestoreUrl}:runQuery`, {
      method: 'POST',
      headers: auth ? headers : { 'Content-Type': 'application/json' },
      body: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'publications' }], limit } }),
    });
    expect((await list(10, true)).status).toBe(200);
    expect((await list(1000, true)).status).toBe(403);
    expect((await list(10, false)).status).toBe(403);
  });

  test('the library card opens the same dialog and shows the change', async ({ page }) => {
    await signIn(page);
    await page.goto('/books', { waitUntil: 'domcontentloaded' });
    const badge = page.getByTestId(`book-card-public-badge-${bookId}`);
    const openFromCard = async (label) => {
      await page.getByTestId(`book-card-menu-${bookId}`).click();
      await expect(page.getByTestId('book-card-publish')).toHaveText(label);
      await page.getByTestId('book-card-publish').click();
    };
    await expect(badge).toBeVisible();
    for (const kind of ['movie', 'book']) {
      await openFromCard('Published');
      await page.getByTestId(`publish-kind-${kind}`).check();
      await page.getByTestId('publish-remove').click();
      await expect(page.getByTestId('publish-dialog')).toHaveCount(0);
    }
    await expect(badge).toHaveCount(0);
    for (const kind of ['movie', 'book']) {
      await openFromCard(kind === 'movie' ? 'Publish' : 'Published');
      await page.getByTestId(`publish-kind-${kind}`).check();
      await page.getByTestId('publish-confirm').click();
      await expect(page.getByTestId('publish-dialog')).toHaveCount(0);
      await expect(badge).toBeVisible();
    }
  });

  test('making it private removes the card, the link and the copy', async ({ page }) => {
    await signIn(page);
    await openPublish(page);
    await page.getByTestId('publish-kind-book').check();
    const { versionId } = await readDoc(`publications/book_${bookId}`);
    await page.getByTestId('publish-remove').click();
    await expect(page.getByTestId('publish-dialog')).toHaveCount(0);
    expect(await readDoc(`publications/book_${bookId}`)).toBeNull();
    expect(await listDocIds(`publications/book_${bookId}/versions/${versionId}/parts`)).toEqual([]);
    await page.goto(`/p/book_${bookId}`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('publication-missing')).toBeVisible();
  });

  test('deleting the book removes its published movie', async () => {
    const { versionId } = await readDoc(`publications/movie_${bookId}`);
    await deleteDoc(`books/${bookId}`);
    await expect.poll(() => readDoc(`publications/movie_${bookId}`), { timeout: 30_000 }).toBeNull();
    await expect.poll(() => listDocIds(`publications/movie_${bookId}/versions/${versionId}/parts`)).toEqual([]);
  });
});
