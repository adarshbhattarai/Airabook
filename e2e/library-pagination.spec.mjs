// The Books and Movies libraries read one page of books at a time from Firestore, inside their
// container, through the real security rules on the emulators. Uses its own account so the number
// of books is known.
import { test, expect } from '@playwright/test';
import { mockPersonalWorkspaceAccess } from './helpers/personal-workspace.mjs';
import { createAuthUser, deleteAuthUser, deleteDoc, queryBooksAs, readDoc, writeDoc } from './helpers/emulator-admin.mjs';

const run = Date.now().toString(36);
const uid = `library-e2e-${run}`;
const account = { email: `${uid}@airabook.dev`, password: 'LibraryE2e2026' };
const otherUid = `${uid}-other`;
const bookIdAt = (index) => `${uid}-book-${String(index).padStart(2, '0')}`;
const sharedId = `${uid}-shared`;
const foreignId = `${uid}-foreign`;
const undatedId = `${uid}-undated`;
const addedId = `${uid}-added`;
const OWNED = 19;

const bookDoc = (title, index, extra = {}) => ({
  babyName: title,
  ownerId: uid,
  members: { [uid]: 'Owner' },
  isPublic: false,
  updatedAt: new Date(Date.UTC(2026, 10, 1 + index)),
  ...extra,
});

const signIn = async (page, person = account) => {
  await mockPersonalWorkspaceAccess(page);
  await page.route('**/api/v1/videos/book-summaries**', (route) => {
    const ids = new URL(route.request().url()).searchParams.getAll('bookIds');
    return route.fulfill({
      json: { success: true, data: { books: ids.map((bookId) => ({ bookId, state: 'NONE', readyPages: 0, activeClips: 0, reviewClips: 0 })) } },
    });
  });
  await page.goto('/login', { waitUntil: 'domcontentloaded' });
  await page.locator('input[type="email"], input[name="email"]').fill(person.email);
  await page.locator('input[type="password"], input[name="password"]').fill(person.password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.waitForURL('**/dashboard', { timeout: 15_000 });
};

const cards = (page) => page.getByTestId('library-grid').locator('article');

test.describe('Library pagination', () => {
  test.describe.configure({ mode: 'serial' });
  test.skip(process.env.PLAYWRIGHT_USE_EMULATOR !== 'true', 'Needs the Firebase emulators.');
  test.setTimeout(60_000);

  test.beforeAll(async () => {
    await createAuthUser({ uid, ...account });
    const owned = Array.from({ length: OWNED }, (_, index) => index);
    await Promise.all([
      ...owned.map((index) => writeDoc(`books/${bookIdAt(index)}`, bookDoc(`Library book ${index + 1}`, index))),
      writeDoc(`books/${sharedId}`, bookDoc('Shared by a friend', 1, {
        ownerId: otherUid, members: { [otherUid]: 'Owner', [uid]: 'Co-author' },
      })),
      writeDoc(`books/${foreignId}`, bookDoc('Not mine', 1, { ownerId: otherUid, members: { [otherUid]: 'Owner' } })),
    ]);
    await writeDoc(`users/${uid}`, {
      uid,
      email: account.email,
      displayName: 'Library Tester',
      accessibleBookIds: [
        ...owned.map((index) => ({ bookId: bookIdAt(index), title: `Library book ${index + 1}`, coverImage: null })),
        { bookId: sharedId, title: 'Shared by a friend', coverImage: null },
      ],
      accessibleAlbums: [],
      billing: { planTier: 'creator', planLabel: 'Creator QA', creditBalance: 150 },
    });
  });

  test.afterAll(async () => {
    const ids = [...Array.from({ length: OWNED }, (_, index) => bookIdAt(index)), sharedId, foreignId, undatedId, addedId];
    await Promise.all(ids.map((id) => deleteDoc(`books/${id}`)));
    await deleteAuthUser(uid);
    await deleteDoc(`users/${uid}`);
  });

  test('pages through own books, last edited first, without a sideways strip', async ({ page }) => {
    await signIn(page);
    await page.goto('/books');

    await expect(cards(page)).toHaveCount(9);
    await expect(cards(page).first()).toContainText('Library book 19');
    await expect(page.getByTestId('library-range')).toHaveText('1–9 of 19 books');
    await expect(page.getByTestId('library-previous')).toBeDisabled();
    const overflow = await page.getByTestId('library-grid').evaluate((grid) => grid.scrollWidth - grid.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);

    await page.getByTestId('library-next').click();
    await expect(page.getByTestId('library-range')).toHaveText('10–18 of 19 books');
    await expect(cards(page).first()).toContainText('Library book 10');

    await page.getByTestId('library-next').click();
    await expect(cards(page)).toHaveCount(1);
    await expect(cards(page).last()).toContainText('Library book 1');
    await expect(page.getByTestId('library-next')).toBeDisabled();

    await page.getByTestId('library-previous').click();
    await expect(page.getByTestId('library-range')).toHaveText('10–18 of 19 books');
  });

  test('books stand three to a row with room around the whole cover', async ({ page }) => {
    await signIn(page);
    for (const [width, columns] of [[1440, 3], [900, 2], [390, 1]]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto('/books');
      const panels = cards(page).getByTestId('book-cover-panel');
      await expect(panels).toHaveCount(9);
      const boxes = await panels.evaluateAll((all) => all.map((panel) => {
        const outer = panel.getBoundingClientRect();
        const cover = panel.querySelector('.book-cover').getBoundingClientRect();
        return { top: outer.top, shape: cover.width / cover.height, room: Math.min(cover.top - outer.top, outer.bottom - cover.bottom, cover.left - outer.left) };
      }));
      expect(boxes.filter(({ top }) => Math.abs(top - boxes[0].top) < 1), `${width}px`).toHaveLength(columns);
      for (const { shape, room } of boxes) {
        expect(shape).toBeCloseTo(0.75, 1);
        expect(room).toBeGreaterThan(8);
      }
    }
  });

  test('a book without a cover image keeps a readable colored cover in every theme', async ({ page }) => {
    await signIn(page);
    for (const theme of ['light', 'dark', 'matrix']) {
      await page.evaluate((value) => localStorage.setItem('airabook-theme', value), theme);
      await page.goto('/books');
      await expect(page.locator('html')).toHaveClass(new RegExp(`theme-${theme}`));
      const cover = cards(page).first().getByTestId('book-cover-title');
      await expect(cover).toHaveText('Library book 19');
      const colors = await cover.locator('span').evaluate((element) => ({ chosen: element.style.color, title: getComputedStyle(element).color }));
      expect(colors.title, theme).toBe(colors.chosen);
    }
  });

  test('a cover image replaces the drawn cover only once it has loaded', async ({ page }) => {
    const [slowId, brokenId] = [bookIdAt(18), bookIdAt(17)];
    const covers = { [slowId]: 'https://covers.test/slow.png', [brokenId]: 'https://covers.test/broken.png' };
    let send;
    const held = new Promise((resolve) => { send = resolve; });
    await page.route('https://covers.test/**', async (route) => {
      if (route.request().url().includes('broken')) return route.fulfill({ status: 404 });
      await held;
      return route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="3" height="4"/>' });
    });
    for (const [id, coverImageUrl] of Object.entries(covers)) await writeDoc(`books/${id}`, { ...(await readDoc(`books/${id}`)), coverImageUrl });
    try {
      await signIn(page);
      await page.goto('/books');
      const slow = page.getByTestId(`book-card-${slowId}`);
      await expect(slow.locator('img')).toHaveCSS('opacity', '0');
      await expect(slow.getByTestId('book-cover-title')).toHaveText('Library book 19');
      send();
      await expect(slow.locator('img')).toHaveCSS('opacity', '1');
      await expect(slow.getByTestId('book-cover-title')).toHaveCount(0);

      const broken = page.getByTestId(`book-card-${brokenId}`);
      await expect(broken.locator('img')).toHaveCount(0);
      await expect(broken.getByTestId('book-cover-title')).toHaveText('Library book 18');
    } finally {
      send();
      for (const [index, id] of [[18, slowId], [17, brokenId]]) await writeDoc(`books/${id}`, bookDoc(`Library book ${index + 1}`, index));
    }
  });

  test('lists shared books in their own tab', async ({ page }) => {
    await signIn(page);
    await page.goto('/books');
    await page.getByTestId('library-tab-shared').click();
    await expect(cards(page)).toHaveCount(1);
    await expect(cards(page)).toContainText('Shared by a friend');
    await expect(page.getByTestId('library-next')).toHaveCount(0);

    // Only the owner can publish.
    await page.getByTestId(`book-card-menu-${sharedId}`).click();
    await expect(page.getByTestId('book-card-delete')).toBeVisible();
    await expect(page.getByTestId('book-card-publish')).toHaveCount(0);
  });

  test('pages the Movies library and opens a movie from a later page', async ({ page }) => {
    await signIn(page);
    await page.goto('/movies');
    await expect(cards(page)).toHaveCount(9);
    await page.getByTestId('library-next').click();
    await expect(page.getByTestId('library-range')).toHaveText('10–18 of 19');
    await page.getByTestId(`movies-book-card-${bookIdAt(9)}`).click();
    await expect(page.getByTestId('movies-workspace-shell')).toContainText('Library book 10');
  });

  test('the public tabs load when opened, stay in the address and keep own counts apart', async ({ page }) => {
    const publication = (kind, index) => [`${kind}_${foreignId}_${index}`, {
      kind, bookId: `${foreignId}_${index}`, title: `Public ${kind} ${index}`, description: '', authorName: 'Someone else', coverUrl: null,
      contents: [], partCount: index, versionId: 'v1', publishedAt: new Date(Date.UTC(2036, 0, index)), updatedAt: new Date(Date.UTC(2036, 0, index)),
    }];
    const publications = [...Array.from({ length: 10 }, (_, index) => publication('book', index + 1)), publication('movie', 1)];
    for (const [id, data] of publications) await writeDoc(`publications/${id}`, data);
    const publicCards = page.locator('[data-testid^="publication-card-"]');
    try {
      await signIn(page);
      await page.goto('/books?from=mail');
      await expect(cards(page)).toHaveCount(9);
      await expect(publicCards).toHaveCount(0);

      await page.getByTestId('library-tab-public').click();
      await expect(page).toHaveURL(/\/books\?from=mail&tab=public$/);
      await expect(page.getByRole('heading', { name: 'Public books' })).toBeVisible();
      await expect(publicCards).toHaveCount(9);
      await expect(publicCards.first()).toContainText('Public book 10');
      await expect(publicCards.first()).toContainText('Someone else · 10 pages');
      await expect(publicCards.first().getByRole('button')).toHaveCount(0);
      await expect(page.getByTestId('library-tab-owned')).toContainText('19');
      await expect(page.getByTestId('library-range')).toHaveCount(0);
      await expect(page.getByText('Current plan')).toHaveCount(0);
      await page.getByTestId('published-more').click();
      await expect(page.getByTestId(publications.map(([id]) => `publication-card-${id}`)[0])).toBeVisible();

      await page.reload();
      await expect(page.getByTestId('library-tab-public')).toHaveAttribute('aria-selected', 'true');
      await publicCards.first().click();
      await page.getByRole('link', { name: 'Public books' }).click();
      await expect(publicCards.first()).toBeVisible();
      await page.goto('/books');
      await page.getByTestId('library-tab-public').click();
      await expect(publicCards.first()).toBeVisible();
      await page.goBack();
      await expect(page.getByTestId('library-range')).toHaveText('1–9 of 19 books');

      await page.goto('/movies?tab=public');
      await expect(page.getByRole('heading', { name: 'Public movies' })).toBeVisible();
      await expect(publicCards.first()).toContainText('Public movie 1');
      await expect(publicCards.first()).toContainText('1 clip');
    } finally {
      for (const [id] of publications) await deleteDoc(`publications/${id}`);
    }
  });

  test('someone without a book can open the public books and movies', async ({ page }) => {
    const newcomer = { uid: `${uid}-new`, email: `${uid}-new@airabook.dev`, password: account.password };
    const publicId = (kind) => `${kind}_${foreignId}`;
    await createAuthUser(newcomer);
    await writeDoc(`users/${newcomer.uid}`, { uid: newcomer.uid, email: newcomer.email, displayName: 'Newcomer', accessibleBookIds: [], accessibleAlbums: [], billing: { planTier: 'free' } });
    for (const kind of ['book', 'movie']) {
      await writeDoc(`publications/${publicId(kind)}`, {
        kind, bookId: foreignId, title: `Public ${kind}`, description: '', authorName: 'Someone else', coverUrl: null,
        contents: [], partCount: 1, versionId: 'v1', publishedAt: new Date(Date.UTC(2036, 1, 1)), updatedAt: new Date(Date.UTC(2036, 1, 1)),
      });
    }
    try {
      await signIn(page, newcomer);
      for (const [name, kind] of [['Books', 'book'], ['Movies', 'movie']]) {
        await page.getByRole('link', { name, exact: true }).click();
        await expect(page.getByTestId(`${kind}s-empty-state`)).toBeVisible();
        await expect(page.getByRole('button', { name: 'Create your first book' })).toBeVisible();
        await page.getByTestId('library-tab-public').click();
        await expect(page.getByTestId(`publication-card-${publicId(kind)}`)).toContainText(`Public ${kind}`);
      }
    } finally {
      for (const kind of ['book', 'movie']) await deleteDoc(`publications/${publicId(kind)}`);
      await deleteAuthUser(newcomer.uid);
      await deleteDoc(`users/${newcomer.uid}`);
    }
  });

  test('still lists a book that has no edit date', async ({ page }) => {
    const { updatedAt, ...undated } = bookDoc('Undated book', 0);
    await writeDoc(`books/${undatedId}`, undated);
    await signIn(page);
    await page.goto('/books');
    await expect(page.getByTestId('library-range')).toHaveText('1–9 of 20 books');
    await page.getByTestId('library-next').click();
    await expect(page.getByTestId('library-range')).toHaveText('10–18 of 20 books');
    await page.getByTestId('library-next').click();
    await expect(page.getByTestId(`book-card-${undatedId}`)).toBeVisible();
    await deleteDoc(`books/${undatedId}`);
  });

  test('shows edits on return and new books while open, without a reload', async ({ page }) => {
    await signIn(page);
    await page.goto('/books');
    await expect(cards(page).first()).toContainText('Library book 19');

    // An edit made elsewhere shows on the next visit.
    await page.getByRole('link', { name: 'Movies', exact: true }).click();
    await expect(page.getByTestId('movies-landing-shell')).toBeVisible();
    await writeDoc(`books/${bookIdAt(4)}`, bookDoc('Freshly renamed', OWNED + 1));
    await page.getByRole('link', { name: 'Books', exact: true }).click();
    await expect(cards(page).first()).toContainText('Freshly renamed');

    // A book added to the user's access list shows while the library is open.
    const user = await readDoc(`users/${uid}`);
    await writeDoc(`books/${addedId}`, bookDoc('Just added', OWNED + 2));
    await writeDoc(`users/${uid}`, {
      ...user, accessibleBookIds: [...user.accessibleBookIds, { bookId: addedId, title: 'Just added', coverImage: null }],
    });
    await expect(cards(page).first()).toContainText('Just added');
    await writeDoc(`users/${uid}`, user);
    await deleteDoc(`books/${addedId}`);
  });

  test('deleting the only book on the last page steps back to the previous page', async ({ page }) => {
    // Of the 19 books, the third page holds one.
    await signIn(page);
    await page.goto('/books');
    await page.getByTestId('library-next').click();
    await expect(page.getByTestId('library-range')).toHaveText('10–18 of 19 books');
    await page.getByTestId('library-next').click();
    await expect(cards(page)).toHaveCount(1);

    await page.getByTestId(`book-card-menu-${bookIdAt(0)}`).click();
    await page.getByTestId('book-card-delete').click();
    await page.getByTestId('book-delete-confirm').click();
    await expect(page.getByTestId('library-range')).toHaveText('10–18 of 18 books');
    await expect(cards(page)).toHaveCount(9);
  });

  test('the rules refuse a query for books the user has no part in', async () => {
    const own = await queryBooksAs(account, 'ownerId', uid);
    expect(own.status).toBe(200);
    const foreign = await queryBooksAs(account, 'ownerId', otherUid);
    expect(foreign.status).toBe(403);
    const everyPublic = await queryBooksAs(account, 'isPublic', true);
    expect(everyPublic.status).toBe(403);
  });
});
