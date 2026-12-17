import { test, expect } from '@playwright/test';
import { mockPersonalWorkspaceAccess } from './helpers/personal-workspace.mjs';

const email = process.env.PLAYWRIGHT_EMAIL || '';
const password = process.env.PLAYWRIGHT_PASSWORD || '';
const json = (body, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) });

const signIn = async (page) => {
  test.skip(process.env.PLAYWRIGHT_USE_EMULATOR !== 'true', 'Authentication uses the isolated Firebase emulator.');
  test.skip(!email || !password, 'Set PLAYWRIGHT_EMAIL and PLAYWRIGHT_PASSWORD to run PDF import coverage.');
  await mockPersonalWorkspaceAccess(page);
  await page.goto('/login', { waitUntil: 'domcontentloaded' });
  await page.locator('input[type="email"], input[name="email"]').fill(email);
  await page.locator('input[type="password"], input[name="password"]').fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.waitForURL('**/dashboard', { timeout: 15_000 });
};

const mockImportApi = async (page, state) => {
  await page.route('**/api/v1/accounts/smoke-personal/files/import-url', async (route) => {
    state.importBody = route.request().postDataJSON();
    await route.fulfill(json({ id: 'file-link-1', name: 'book.pdf', documentType: 'PDF', status: 'READY' }, 201));
  });
  await page.route('**/api/v1/accounts/smoke-personal/upload', async (route) => {
    state.uploaded = true;
    await route.fulfill(json({ id: 'file-up-1', name: 'notes.pdf', documentType: 'PDF', status: 'READY' }, 201));
  });
  await page.route(/\/files\/[^/]+\/execute$/, async (route) => {
    state.executeBody = route.request().postDataJSON();
    await route.fulfill(json({ executionId: 'exec-1', status: 'QUEUED' }, 202));
  });
  await page.route(/\/files\/[^/]+\/executions\/exec-1$/, async (route) => {
    await route.fulfill(json({ executionId: 'exec-1', status: 'COMPLETED', progress: 100, resultBookId: 'pdf_exec-1' }));
  });
};

test.describe('Create book from a PDF', () => {
  test('shows the PDF panel only for the From a PDF mode', async ({ page }) => {
    await signIn(page);
    await page.goto('/create-book', { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('create-book-pdf-panel')).toHaveCount(0);
    await page.getByTestId('create-book-from-pdf').click();
    await expect(page.getByTestId('create-book-pdf-panel')).toBeVisible();
    await page.getByTestId('pdf-source-link').click();
    await expect(page.getByTestId('pdf-url-input')).toBeVisible();
  });

  test('imports a PDF link into a new book with Nepali translation', async ({ page }) => {
    const state = {};
    await mockImportApi(page, state);
    await signIn(page);
    await page.goto('/create-book', { waitUntil: 'domcontentloaded' });
    await page.getByLabel('Book title').fill('Imported book');
    await page.getByTestId('create-book-from-pdf').click();
    await page.getByTestId('pdf-source-link').click();
    await page.getByTestId('pdf-url-input').fill('https://example.com/book.pdf');
    await page.getByTestId('pdf-translate-switch').click();
    await page.getByTestId('create-book-submit').click();
    await page.waitForURL('**/book/pdf_exec-1', { timeout: 15_000 });
    expect(state.importBody).toEqual({ url: 'https://example.com/book.pdf', scope: 'library' });
    expect(state.executeBody.operation).toBe('PDF_TO_BOOK');
    expect(state.executeBody.destination).toEqual({ type: 'NEW_BOOK', title: 'Imported book' });
    expect(state.executeBody.translation).toEqual({ enabled: true, sourceLanguage: 'ne', targetLanguage: 'en' });
  });

  test('uploads a chosen PDF into a new book', async ({ page }) => {
    const state = {};
    await mockImportApi(page, state);
    await signIn(page);
    await page.goto('/create-book', { waitUntil: 'domcontentloaded' });
    await page.getByLabel('Book title').fill('Uploaded book');
    await page.getByTestId('create-book-from-pdf').click();
    await page.getByTestId('pdf-file-input').setInputFiles({ name: 'notes.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n%%EOF') });
    await page.getByTestId('create-book-submit').click();
    await page.waitForURL('**/book/pdf_exec-1', { timeout: 15_000 });
    expect(state.uploaded).toBe(true);
    expect(state.executeBody.translation).toEqual({ enabled: false, sourceLanguage: 'en', targetLanguage: null });
  });
});
