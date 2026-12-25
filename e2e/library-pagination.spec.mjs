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

const signIn = async (page) => {
  await mockPersonalWorkspaceAccess(page);
  await page.route('**/api/v1/videos/book-summaries**', (route) => {
    const ids = new URL(route.request().url()).searchParams.getAll('bookIds');
    return route.fulfill({
      json: { success: true, data: { books: ids.map((bookId) => ({ bookId, state: 'NONE', readyPages: 0, activeClips: 0, reviewClips: 0 })) } },
    });
  });
  await page.goto('/login', { waitUntil: 'domcontentloaded' });
  await page.locator('input[type="email"], input[name="email"]').fill(account.email);
  await page.locator('input[type="password"], input[name="password"]').fill(account.password);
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

    await expect(cards(page)).toHaveCount(8);
    await expect(cards(page).first()).toContainText('Library book 19');
    await expect(page.getByTestId('library-range')).toHaveText('1–8 of 19 books');
    await expect(page.getByTestId('library-previous')).toBeDisabled();
    const overflow = await page.getByTestId('library-grid').evaluate((grid) => grid.scrollWidth - grid.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);

    await page.getByTestId('library-next').click();
    await expect(page.getByTestId('library-range')).toHaveText('9–16 of 19 books');
    await expect(cards(page).first()).toContainText('Library book 11');

    await page.getByTestId('library-next').click();
    await expect(cards(page)).toHaveCount(3);
    await expect(cards(page).last()).toContainText('Library book 1');
    await expect(page.getByTestId('library-next')).toBeDisabled();

    await page.getByTestId('library-previous').click();
    await expect(page.getByTestId('library-range')).toHaveText('9–16 of 19 books');
  });

  test('a book without a cover image keeps a readable colored cover in every theme', async ({ page }) => {
    await signIn(page);
    for (const theme of ['light', 'dark', 'matrix']) {
      await page.evaluate((value) => localStorage.setItem('airabook-theme', value), theme);
      await page.goto('/books');
      await expect(page.locator('html')).toHaveClass(new RegExp(`theme-${theme}`));
      const cover = cards(page).first().locator('span[style*="background-color"]').first();
      const colors = await cover.evaluate((element) => {
        const title = [...element.querySelectorAll('span')].find((node) => node.textContent === 'Library book 19' && !node.children.length);
        return { chosen: element.style.color, title: getComputedStyle(title).color };
      });
      expect(colors.title, theme).toBe(colors.chosen);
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
    await expect(page.getByTestId('library-range')).toHaveText('10–18 of 19 books');
    await page.getByTestId(`movies-book-card-${bookIdAt(9)}`).click();
    await expect(page.getByTestId('movies-workspace-shell')).toContainText('Library book 10');
  });

  test('still lists a book that has no edit date', async ({ page }) => {
    const { updatedAt, ...undated } = bookDoc('Undated book', 0);
    await writeDoc(`books/${undatedId}`, undated);
    await signIn(page);
    await page.goto('/books');
    await expect(page.getByTestId('library-range')).toHaveText('1–8 of 20 books');
    await page.getByTestId('library-next').click();
    await expect(page.getByTestId('library-range')).toHaveText('9–16 of 20 books');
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
    // Leave 17 books, so the third page holds one.
    await Promise.all([deleteDoc(`books/${bookIdAt(18)}`), deleteDoc(`books/${bookIdAt(17)}`)]);
    await signIn(page);
    await page.goto('/books');
    await page.getByTestId('library-next').click();
    await expect(page.getByTestId('library-range')).toHaveText('9–16 of 17 books');
    await page.getByTestId('library-next').click();
    await expect(cards(page)).toHaveCount(1);

    await page.getByTestId(`book-card-menu-${bookIdAt(0)}`).click();
    await page.getByTestId('book-card-delete').click();
    await page.getByTestId('book-delete-confirm').click();
    await expect(page.getByTestId('library-range')).toHaveText('9–16 of 16 books');
    await expect(cards(page)).toHaveCount(8);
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
