import { test, expect } from '@playwright/test';
import { mockPersonalWorkspaceAccess } from './helpers/personal-workspace.mjs';
import { setEmulatorFieldAsAdmin } from './helpers/firestore-emulator.mjs';

const email = process.env.PLAYWRIGHT_EMAIL || '';
const password = process.env.PLAYWRIGHT_PASSWORD || '';
const bookId = process.env.PLAYWRIGHT_BOOK_ID || 'book-debug-001';
const source = {
  type: 'ACCOUNT_FILE',
  accountId: 'smoke-personal',
  fileId: 'file-src-1',
  fileName: 'bichar bigyan.pdf',
  documentType: 'PDF',
  translatedFrom: 'ne',
  translatedTo: 'en',
};
const pdf = Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF');

const signIn = async (page) => {
  await mockPersonalWorkspaceAccess(page);
  await page.goto('/login', { waitUntil: 'domcontentloaded' });
  await page.locator('input[type="email"], input[name="email"]').fill(email);
  await page.locator('input[type="password"], input[name="password"]').fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.waitForURL('**/dashboard', { timeout: 15_000 });
};

test.describe('Imported book source file', () => {
  test.describe.configure({ mode: 'serial' });
  test.skip(process.env.PLAYWRIGHT_USE_EMULATOR !== 'true', 'Writes the book source with the Firestore emulator admin.');
  test.skip(!email || !password, 'Set PLAYWRIGHT_EMAIL and PLAYWRIGHT_PASSWORD to use the seeded emulator account.');

  test.beforeEach(async () => { await setEmulatorFieldAsAdmin(`books/${bookId}`, 'source', source); });
  test.afterEach(async () => { await setEmulatorFieldAsAdmin(`books/${bookId}`, 'source', undefined); });

  test('opens the original PDF from the chip next to the book title', async ({ page }) => {
    let requested = '';
    await page.route('**/api/v1/accounts/smoke-personal/files/file-src-1/content', async (route) => {
      requested = route.request().headers().authorization || '';
      await route.fulfill({ status: 200, contentType: 'application/pdf', body: pdf });
    });
    await signIn(page);
    await page.goto(`/book/${bookId}`, { waitUntil: 'domcontentloaded' });

    const chip = page.getByTestId('book-source-chip');
    await expect(chip).toHaveText('bichar bigyan.pdf');
    await expect(chip).toHaveAttribute('title', /Translated from Nepali to English/);
    await chip.click();
    await expect(page.getByTestId('book-source-dialog')).toContainText('Translated from Nepali to English');
    await expect(page.getByTestId('book-source-frame')).toHaveAttribute('src', /^blob:/);
    expect(requested).toMatch(/^Bearer /);
    await page.getByTestId('book-source-close').click();
    await expect(page.getByTestId('book-source-dialog')).toHaveCount(0);
  });

  test('explains when the original file was removed', async ({ page }) => {
    await page.route('**/api/v1/accounts/smoke-personal/files/file-src-1/content', (route) =>
      route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ message: 'File was not found.' }) }));
    await signIn(page);
    await page.goto(`/book/${bookId}`, { waitUntil: 'domcontentloaded' });
    await page.getByTestId('book-source-chip').click();
    await expect(page.getByTestId('book-source-error')).toContainText('removed from My files');
  });
});
