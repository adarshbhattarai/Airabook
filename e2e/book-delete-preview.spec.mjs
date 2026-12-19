import { test, expect } from '@playwright/test';
import { mockPersonalWorkspaceAccess } from './helpers/personal-workspace.mjs';

const email = process.env.PLAYWRIGHT_EMAIL || '';
const password = process.env.PLAYWRIGHT_PASSWORD || '';
const bookId = process.env.PLAYWRIGHT_BOOK_ID || 'book-debug-001';

const signIn = async (page) => {
  await mockPersonalWorkspaceAccess(page);
  await page.goto('/login', { waitUntil: 'domcontentloaded' });
  await page.locator('input[type="email"], input[name="email"]').fill(email);
  await page.locator('input[type="password"], input[name="password"]').fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.waitForURL('**/dashboard', { timeout: 15_000 });
};

const openDeleteDialog = async (page) => {
  await page.goto('/books', { waitUntil: 'domcontentloaded' });
  const menu = page.getByTestId(`book-card-menu-${bookId}`);
  await menu.waitFor({ timeout: 15_000 });
  await menu.click();
  await page.getByTestId('book-card-delete').click();
  await expect(page.getByTestId('book-delete-dialog')).toBeVisible();
};

test.describe('Book delete confirmation', () => {
  test.skip(!email || !password, 'Set PLAYWRIGHT_EMAIL and PLAYWRIGHT_PASSWORD to use the seeded emulator account.');

  test('lists the My files source that will be deleted and the file that stays', async ({ page }) => {
    let authorization = '';
    await page.route(`**/api/v1/books/${bookId}/deletion-preview`, async (route) => {
      authorization = route.request().headers().authorization || '';
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          bookId,
          files: [
            { fileId: 'f1', name: 'bichar bigyan.pdf', action: 'DELETE', reason: null },
            { fileId: 'f2', name: 'shared notes.md', action: 'KEEP', reason: 'USED_BY_ANOTHER_BOOK' },
          ],
        }),
      });
    });
    await signIn(page);
    await openDeleteDialog(page);

    const preview = page.getByTestId('book-delete-preview');
    await expect(preview).toContainText('All its chapters and pages');
    await expect(page.getByTestId('book-delete-preview-media')).toContainText('Assets Registry');
    await expect(page.getByTestId('book-delete-preview-file-deleted')).toHaveText(/bichar bigyan\.pdf from My files/);
    await expect(page.getByTestId('book-delete-preview-file-kept'))
      .toHaveText(/shared notes\.md, because another book was made from it/);
    expect(authorization).toMatch(/^Bearer /);

    await page.getByTestId('book-delete-cancel').click();
    await expect(page.getByTestId('book-delete-dialog')).toHaveCount(0);
  });

  test('falls back to a general warning when the server cannot say', async ({ page }) => {
    await page.route(`**/api/v1/books/${bookId}/deletion-preview`, (route) =>
      route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ message: 'down' }) }));
    await signIn(page);
    await openDeleteDialog(page);

    await expect(page.getByTestId('book-delete-preview-files-unknown'))
      .toContainText('unless another book or chat still uses it');
    await expect(page.getByTestId('book-delete-confirm')).toBeEnabled();
    await page.getByTestId('book-delete-cancel').click();
  });
});
