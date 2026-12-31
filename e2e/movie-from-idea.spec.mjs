// A movie made from an idea, without a book. Spring keeps it in a hidden book of its own (kind MOVIE), which only the
// Movie library may show. The movies API is mocked; Firestore, its rules and the deletion cleanup are real.
import { test, expect } from '@playwright/test';
import { mockPersonalWorkspaceAccess } from './helpers/personal-workspace.mjs';
import { createAuthUser, deleteAuthUser, deleteDoc, listDocIds, listObjects, readDoc, uploadObject, writeDoc } from './helpers/emulator-admin.mjs';

const uid = `idea-e2e-${Date.now().toString(36)}`;
const account = { email: `${uid}@airabook.dev`, password: 'IdeaE2e2026' };
const bookId = `${uid}-book`;
const hiddenId = `movie_${uid}`;
const movieId = `mov_${uid}`;
const range = (max, defaultCount) => ({ max, defaultCount });
const formats = {
  available: true, promptAvailable: true, veoAvailable: true, styles: [], creditsPerVeoClip: 540, creditsPerManimClip: 85, creditsPerNarratedMinute: 40,
  formats: [{ id: 'AUTO', label: 'Auto' }, { id: 'EXPLAINER', label: 'Explainer' }, { id: 'DOCUMENTARY', label: 'Documentary' }],
  outputTypes: [
    { id: 'MOVIE', label: 'Movie', aspects: ['16:9', '9:16'], minSeconds: 300, maxSeconds: 600, defaultSeconds: 360, veoClips: range(4, 2), manimClips: range(15, 8) },
    { id: 'SHORT', label: 'Short', aspects: ['9:16'], minSeconds: 30, maxSeconds: 60, defaultSeconds: 45, veoClips: range(2, 1), manimClips: range(4, 2) },
  ],
};
const movie = (change = {}) => ({
  movieId, bookId: hiddenId, createdBy: uid, title: 'The fox at sea', outputType: 'SHORT', aspects: ['9:16'], sourceKind: 'PROMPT', status: 'PLANNING',
  items: [], skippedPages: [], warnings: [], creditsUsed: 0, timelineVersion: 0, stitchCredits: 0, updatedAt: new Date().toISOString(), ...change,
});

/** What Spring writes for such a movie. */
const writeHiddenBook = async () => {
  await writeDoc(`books/${hiddenId}`, {
    kind: 'MOVIE', movieId, babyName: 'A fox learns to sail', ownerId: uid, members: { [uid]: 'Owner' }, isPublic: false, chapterCount: 1,
    createdAt: new Date(Date.UTC(2026, 11, 2)), updatedAt: new Date(Date.UTC(2026, 11, 2)),
  });
  await writeDoc(`books/${hiddenId}/chapters/idea`, { title: 'A fox learns to sail', order: '1', ownerId: uid });
  await writeDoc(`books/${hiddenId}/chapters/idea/pages/idea`, { pageName: 'A fox learns to sail', note: '<p>A fox learns to sail</p>', plainText: 'A fox learns to sail', order: '1' });
  await writeDoc(`books/${hiddenId}/movies/${movieId}`, { status: 'AWAITING_APPROVAL' });
};

const signIn = async (page, options = {}) => {
  const api = { created: [], formats: { ...formats, ...options.formats }, movie: movie() };
  await mockPersonalWorkspaceAccess(page);
  const reply = (route, data, status = 200) => route.fulfill({ status, json: { status: 'success', success: true, data } });
  await page.route('**/api/v1/videos/book-summaries**', (route) => reply(route, {
    books: new URL(route.request().url()).searchParams.getAll('bookIds').map((id) => ({
      bookId: id, state: 'NONE', readyPages: 0, totalClips: 0, movies: [],
      unfinishedMovie: id === hiddenId ? { movieId, title: 'The fox at sea', status: 'AWAITING_APPROVAL', own: true } : null,
    })),
  }));
  await page.route(/\/api\/v1\/movies(\/|\?|$)/, (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.split('/api/v1/movies')[1];
    if (request.method() === 'OPTIONS') return route.fallback();
    if (path === '/formats') return reply(route, api.formats);
    if (path === '' && request.method() === 'POST') {
      api.created.push(request.postDataJSON());
      return reply(route, api.movie, 202);
    }
    if (path.endsWith('/stream')) return route.fulfill({ contentType: 'text/event-stream', body: '' });
    return reply(route, api.movie);
  });
  await page.goto('/login', { waitUntil: 'domcontentloaded' });
  await page.locator('input[type="email"], input[name="email"]').fill(account.email);
  await page.locator('input[type="password"], input[name="password"]').fill(account.password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.waitForURL('**/dashboard', { timeout: 15_000 });
  return api;
};

test.describe('A movie from an idea', () => {
  test.describe.configure({ mode: 'serial' });
  test.skip(process.env.PLAYWRIGHT_USE_EMULATOR !== 'true', 'Needs the Firebase emulators.');
  test.setTimeout(60_000);

  const writeUser = (books) => writeDoc(`users/${uid}`, {
    uid, email: account.email, displayName: 'Idea Tester', accessibleAlbums: [], quotaCounters: { books: books.length, pages: 1, storageBytesUsed: 0 },
    accessibleBookIds: books, billing: { planTier: 'creator', planLabel: 'Creator QA', creditBalance: 150 },
  });

  test.beforeAll(async () => {
    await createAuthUser({ uid, ...account });
    await writeDoc(`books/${bookId}`, { babyName: 'Tides', ownerId: uid, members: { [uid]: 'Owner' }, isPublic: false, updatedAt: new Date(Date.UTC(2026, 11, 1)) });
    await writeUser([{ bookId, title: 'Tides', coverImage: null }]);
  });
  test.afterAll(async () => {
    await Promise.all([`books/${bookId}`, `books/${hiddenId}`, `users/${uid}`, `bookDeletions/${hiddenId}`].map((path) => deleteDoc(path).catch(() => {})));
    await deleteAuthUser(uid);
  });

  test('is planned from the words alone, as a short unless another kind is chosen', async ({ page }) => {
    const api = await signIn(page);
    await page.goto('/movies');
    await page.getByTestId('movies-create-new').click();
    const dialog = page.getByTestId('movies-create-dialog');
    await expect(dialog.getByTestId('create-video-submit')).toBeDisabled();
    await expect(dialog.getByTestId('create-video-type-SHORT')).toHaveAttribute('aria-checked', 'true');
    await dialog.getByTestId('create-video-idea').fill('  A fox learns to sail  ');
    await dialog.getByTestId('create-video-advanced').click();
    await expect(dialog.getByTestId('create-video-whole-book')).toHaveCount(0);
    await dialog.getByTestId('create-video-advanced').click();
    await dialog.getByTestId('create-video-submit').click();

    await page.waitForURL(`**/movies/${hiddenId}/${movieId}`);
    expect(api.created).toHaveLength(1);
    expect(api.created[0]).toMatchObject({ source: { kind: 'PROMPT' }, instruction: 'A fox learns to sail', outputType: 'SHORT', review: 'REVIEW_PLAN' });
    expect(api.created[0]).not.toHaveProperty('bookId');
    await expect(page.getByTestId('movie-progress')).toContainText('writing the script');
    await page.getByRole('link', { name: 'Movie library' }).click();
    await expect(page).toHaveURL(/\/movies$/);
  });

  test('a book can still be picked, and is the only choice on an older server', async ({ page }) => {
    const api = await signIn(page);
    await page.goto('/movies');
    await page.getByTestId('movies-create-new').click();
    await page.getByTestId('movies-create-tab-book').click();
    await page.getByRole('button', { name: 'Open movie workspace' }).click();
    await expect(page).toHaveURL(new RegExp(`bookId=${bookId}&create=video`));

    api.formats = { ...formats, promptAvailable: undefined };
    await page.goto('/movies');
    await page.getByTestId('movies-create-new').click();
    await expect(page.getByRole('button', { name: 'Open movie workspace' })).toBeVisible();
    await expect(page.getByTestId('create-video-idea')).toHaveCount(0);
  });

  test('is listed with the movies and not with the books, and deleting it cleans up without lowering the book count', async ({ page }) => {
    await writeHiddenBook();
    const clip = `renders/${hiddenId}/movies/${movieId}/ex_1/video.mp4`;
    await uploadObject(clip, Buffer.alloc(300, 1), 'video/mp4');
    await expect.poll(async () => (await readDoc(`users/${uid}`)).quotaCounters.storageBytesUsed, { timeout: 20_000 }).toBe(300);
    await signIn(page);
    await page.goto('/books');
    await expect(page.getByTestId(`book-card-${bookId}`)).toBeVisible();
    await expect(page.getByTestId('library-grid').locator('article')).toHaveCount(1);
    await expect(page.getByTestId('library-tab-owned')).toContainText('1');

    await page.goto('/movies');
    const card = page.getByTestId(`movies-book-card-${hiddenId}`);
    await expect(card).toHaveAccessibleName('Review plan: The fox at sea');
    await expect(page.getByTestId('library-tab-owned')).toContainText('2');
    await expect(page.getByTestId(`movies-delete-${bookId}`)).toHaveCount(0);
    await page.getByTestId(`movies-delete-${hiddenId}`).click();
    await expect(page.getByTestId('book-delete-dialog')).toContainText('Delete movie?');
    await page.getByTestId('book-delete-confirm').click();
    await expect(card).toHaveCount(0);
    await page.getByTestId(`undo-${hiddenId}`).click();
    await expect(card).toBeVisible();

    await page.getByTestId(`movies-delete-${hiddenId}`).click();
    await page.getByTestId('book-delete-confirm').click();
    await expect.poll(() => readDoc(`books/${hiddenId}`), { timeout: 15_000 }).toBeNull();
    await expect.poll(() => listObjects(`renders/${hiddenId}/`), { timeout: 20_000 }).toEqual([]);
    await expect.poll(() => listDocIds(`books/${hiddenId}/movies`), { timeout: 20_000 }).toEqual([]);
    await expect.poll(async () => (await readDoc(`users/${uid}`)).quotaCounters.storageBytesUsed, { timeout: 20_000 }).toBe(0);
    await page.waitForTimeout(2_000);
    const { quotaCounters, accessibleBookIds } = await readDoc(`users/${uid}`);
    expect(quotaCounters).toMatchObject({ books: 1, pages: 1 });
    expect(accessibleBookIds.map((book) => book.bookId)).toEqual([bookId]);
  });

  test('hidden movies do not leave gaps in a page of books', async ({ page }) => {
    const ids = Array.from({ length: 10 }, (_, index) => `${uid}-more-${index}`);
    const hidden = ids.map((id) => `movie_${id}`);
    await Promise.all(ids.flatMap((id, index) => [
      writeDoc(`books/${id}`, { babyName: `Tide ${index}`, ownerId: uid, members: { [uid]: 'Owner' }, updatedAt: new Date(Date.UTC(2026, 10, 2 * index + 1)) }),
      writeDoc(`books/${hidden[index]}`, { kind: 'MOVIE', movieId: 'm', babyName: 'Hidden', ownerId: uid, members: { [uid]: 'Owner' }, updatedAt: new Date(Date.UTC(2026, 10, 2 * index + 2)) }),
    ]));
    try {
      await signIn(page);
      await page.goto('/books');
      const cards = page.getByTestId('library-grid').locator('article');
      await expect(cards).toHaveCount(9);
      await expect(page.getByTestId('library-range')).toHaveText('1–9 of 11 books');
      await page.getByTestId('library-next').click();
      await expect(cards).toHaveCount(2);
      await expect(page.getByTestId('library-next')).toBeDisabled();
      await expect(page.getByText('Hidden')).toHaveCount(0);
    } finally {
      await Promise.all([...ids, ...hidden].map((id) => deleteDoc(`books/${id}`)));
    }
  });

  test('someone without a book can start right away', async ({ page }) => {
    await deleteDoc(`books/${bookId}`);
    await writeUser([]);
    await signIn(page);
    await page.goto('/movies');
    await page.getByTestId('movies-first-idea').getByRole('button', { name: 'Describe an idea' }).click();
    await expect(page.getByTestId('create-video-idea')).toBeVisible();
    await expect(page.getByTestId('movies-create-tab-book')).toHaveCount(0);
  });
});
