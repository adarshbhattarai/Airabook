// An account with its own books on the emulators, for specs that need to know exactly which books exist.
import { test } from '@playwright/test';
import { mockPersonalWorkspaceAccess } from './personal-workspace.mjs';
import { createAuthUser, deleteAuthUser, deleteDoc, writeDoc } from './emulator-admin.mjs';

export const bookDate = (day) => new Date(Date.UTC(2026, 10, day, 12));

/**
 * `books` is a list of { id, title, day, shared, chapters }; ids get the account's prefix.
 * A chapter is { id, title, pages: [{ id, name, ...page fields }] }.
 */
export const useBookAccount = (name, books) => {
  const uid = `${name}-${Date.now().toString(36)}`;
  const account = { email: `${uid}@airabook.dev`, password: 'BookAccount2026' };
  const idOf = (id) => `${uid}-${id}`;
  const paths = [];
  const write = (path, data) => { paths.push(path); return writeDoc(path, data); };

  const seed = async () => {
    for (const { id, title, day = 1, shared = false, chapters = [], ...extra } of books) {
      const bookId = idOf(id);
      await write(`books/${bookId}`, {
        babyName: title, title, ownerId: shared ? `${uid}-friend` : uid, isPublic: false, layoutMode: 'standard',
        members: shared ? { [`${uid}-friend`]: 'Owner', [uid]: 'Co-author' } : { [uid]: 'Owner' },
        createdAt: bookDate(day), updatedAt: bookDate(day), ...extra,
      });
      for (const [index, chapter] of chapters.entries()) {
        const path = `books/${bookId}/chapters/${chapter.id}`;
        await write(path, {
          title: chapter.title, order: String(index),
          pagesSummary: chapter.pages.map((page, order) => ({ pageId: page.id, pageName: page.name, shortNote: page.name, order: String(order) })),
        });
        for (const [order, { id: pageId, name: pageName, ...page }] of chapter.pages.entries()) {
          await write(`${path}/pages/${pageId}`, { pageName, note: `<p>${pageName}</p>`, order: String(order), media: [], ...page });
        }
      }
    }
    await write(`users/${uid}`, {
      uid, email: account.email, displayName: 'Book Tester', accessibleAlbums: [],
      accessibleBookIds: books.map(({ id, title, shared = false }) => ({ bookId: idOf(id), title, isOwner: !shared, coverImage: null })),
      billing: { planTier: 'creator', planLabel: 'Creator QA', creditBalance: 150 },
    });
  };

  test.beforeAll(async () => { await createAuthUser({ uid, ...account }); });
  test.beforeEach(seed);
  test.afterAll(async () => {
    await Promise.all([...new Set(paths)].map((path) => deleteDoc(path)));
    await deleteAuthUser(uid);
  });

  const signIn = async (page) => {
    await mockPersonalWorkspaceAccess(page);
    await page.route('**/api/v1/videos/book-summaries**', (route) => route.fulfill({
      json: { success: true, data: { books: new URL(route.request().url()).searchParams.getAll('bookIds')
        .map((bookId) => ({ bookId, state: 'NONE', readyPages: 0, activeClips: 0, reviewClips: 0 })) } },
    }));
    await page.goto('/login', { waitUntil: 'domcontentloaded' });
    await page.locator('input[type="email"], input[name="email"]').fill(account.email);
    await page.locator('input[type="password"], input[name="password"]').fill(account.password);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await page.waitForURL('**/dashboard', { timeout: 15_000 });
  };

  return { uid, idOf, signIn };
};
