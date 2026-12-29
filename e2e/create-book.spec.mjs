import { test, expect } from '@playwright/test';
import { mockPersonalWorkspaceAccess } from './helpers/personal-workspace.mjs';
import { mockFirebaseCallable } from './helpers/mock-firebase-callable.mjs';

const email = process.env.PLAYWRIGHT_EMAIL || '';
const password = process.env.PLAYWRIGHT_PASSWORD || '';
const png = (name, size = 0) => ({
  name,
  mimeType: 'image/png',
  buffer: Buffer.concat([
    Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'),
    Buffer.alloc(size),
  ]),
});

const openForm = async (page) => {
  await page.goto('/create-book', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('heading', { name: 'Create a new book' })).toBeVisible();
};

/** Records what the page asks the createBook function for, without creating anything. */
const mockCreateBook = async (page, answer = { bookId: 'book-debug-001', chapters: [] }) => {
  const calls = [];
  await mockFirebaseCallable(page, 'createBook', (route) => {
    calls.push(route.request().postDataJSON().data);
    return answer.error ? answer : { result: answer };
  });
  return calls;
};

test.describe('Create a new book', () => {
  test.beforeEach(async ({ page }) => {
    test.skip(process.env.PLAYWRIGHT_USE_EMULATOR !== 'true', 'Uses the isolated Firebase emulators.');
    test.skip(!email || !password, 'Set PLAYWRIGHT_EMAIL and PLAYWRIGHT_PASSWORD to run create book coverage.');
    await mockPersonalWorkspaceAccess(page);
    await page.goto('/login', { waitUntil: 'domcontentloaded' });
    await page.locator('input[type="email"]').fill(email);
    await page.locator('input[type="password"]').fill(password);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await page.waitForURL('**/dashboard', { timeout: 15_000 });
  });

  test('a cover can be added, changed and removed, and is previewed', async ({ page }) => {
    await openForm(page);
    await expect(page.getByAltText('Cover preview')).toHaveCount(0);
    await expect(page.getByTitle('Remove image')).toHaveCount(0);

    await page.getByTitle('Upload cover image').setInputFiles(png('first.png'));
    await expect(page.getByAltText('Cover preview')).toBeVisible();
    const first = await page.getByAltText('Cover preview').getAttribute('src');
    await expect(page.getByAltText('Book cover')).toHaveAttribute('src', first);

    await page.getByTitle('Change cover image').setInputFiles(png('second.png', 8));
    await expect(page.getByAltText('Cover preview')).not.toHaveAttribute('src', first);

    await page.getByTitle('Remove image').click();
    await expect(page.getByAltText('Cover preview')).toHaveCount(0);
    await expect(page.getByAltText('Book cover')).toHaveCount(0);
    await expect(page.getByTitle('Upload cover image')).toBeAttached();
  });

  test('a cover over 5MB is refused', async ({ page }) => {
    await openForm(page);
    await page.getByTitle('Upload cover image').setInputFiles(png('large.png', 5 * 1024 * 1024));
    await expect(page.getByText('Image size should be less than 5MB.').first()).toBeVisible();
    await expect(page.getByAltText('Cover preview')).toHaveCount(0);
  });

  test('a blank book is created with its title, subtitle and uploaded cover', async ({ page }) => {
    const calls = await mockCreateBook(page);
    await openForm(page);
    await page.getByLabel('Book title').fill('Harbour days');
    await page.getByLabel('Subtitle (optional)').fill('  Notes from the coast  ');
    await page.getByTitle('Upload cover image').setInputFiles(png('cover.png'));
    await expect(page.getByAltText('Cover preview')).toBeVisible();
    await page.getByRole('button', { name: 'Start Blank' }).click();
    await page.getByTestId('create-book-submit').click();
    await page.waitForURL('**/book/book-debug-001', { timeout: 15_000 });
    await expect(page.getByText('"Harbour days" has been successfully created.').first()).toBeVisible();
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({
      title: 'Harbour days', subtitle: 'Notes from the coast', creationType: 1, promptMode: false, layoutMode: 'standard',
    });
    expect(calls[0].prompt ?? null).toBeNull();
    expect(decodeURIComponent(calls[0].coverImageUrl)).toMatch(/\/covers\/\d+_cover\.png/);
  });

  test('baby journal is the default way to generate chapters', async ({ page }) => {
    const calls = await mockCreateBook(page);
    await openForm(page);
    await expect(page.getByText('Chapters will be auto-generated for a baby journal', { exact: false })).toBeVisible();
    await expect(page.locator('#prompt')).toHaveCount(0);
    await page.getByLabel('Book title').fill('First year');
    await page.getByLabel('Book title').press('Enter');
    await page.waitForURL('**/book/book-debug-001', { timeout: 15_000 });
    expect(calls[0]).toMatchObject({ title: 'First year', creationType: 0, promptMode: false });
    expect(calls[0].coverImageUrl).toBeNull();
  });

  test('a custom prompt is required, stops at 500 characters and is sent', async ({ page }) => {
    const calls = await mockCreateBook(page);
    await openForm(page);
    await page.getByLabel('Book title').fill('Wizard school');
    await page.locator('#prompt-mode').click();
    await page.getByTestId('create-book-submit').click();
    await expect(page.getByText('Please provide a prompt or disable prompt mode.').first()).toBeVisible();
    expect(calls).toHaveLength(0);

    const prompt = page.getByLabel('Describe your book idea');
    await prompt.fill('a'.repeat(499));
    await expect(page.getByText('499/500')).toBeVisible();
    await prompt.press('End');
    await prompt.pressSequentially('bcd');
    await expect(page.getByText('500/500')).toBeVisible();
    await expect(prompt).toHaveValue(`${'a'.repeat(499)}b`);
    await page.getByTestId('create-book-submit').click();
    await page.waitForURL('**/book/book-debug-001', { timeout: 15_000 });
    expect(calls[0]).toMatchObject({ creationType: 0, promptMode: true, prompt: `${'a'.repeat(499)}b` });
  });

  test('the summary follows the choices, and leaving auto-generate turns the custom prompt off', async ({ page }) => {
    await openForm(page);
    await expect(page.getByText('Not set yet')).toBeVisible();
    await expect(page.getByText('Your new book').first()).toBeVisible();
    await expect(page.getByText('AI-assisted (Baby Journal)')).toBeVisible();
    await expect(page.getByText('8–12 (editable later)')).toBeVisible();

    await page.getByLabel('Book title').fill('Harbour days');
    await expect(page.getByText('Not set yet')).toHaveCount(0);
    await expect(page.getByText('Your new book')).toHaveCount(0);
    await expect(page.getByText('Harbour days').first()).toBeVisible();

    await page.locator('#prompt-mode').click();
    await expect(page.getByText('AI-assisted (Custom)')).toBeVisible();
    await page.getByRole('button', { name: 'Start Blank' }).click();
    await expect(page.getByText('Add manually')).toBeVisible();
    await expect(page.locator('#prompt-mode')).toHaveCount(0);
    await page.getByRole('button', { name: 'From a PDF' }).click();
    await expect(page.getByText('Imported from a PDF')).toBeVisible();
    await expect(page.getByText('From PDF bookmarks')).toBeVisible();
    await page.getByRole('button', { name: 'Auto-generate Chapters' }).click();
    await expect(page.getByText('AI-assisted (Baby Journal)')).toBeVisible();
    await expect(page.locator('#prompt-mode')).toHaveAttribute('aria-checked', 'false');
  });

  test('a book that could not be created keeps the form as it was', async ({ page }) => {
    await mockCreateBook(page, { error: { status: 'RESOURCE_EXHAUSTED', message: 'Your plan allows 3 books.' } });
    await openForm(page);
    await page.getByLabel('Book title').fill('One too many');
    await page.getByRole('button', { name: 'Start Blank' }).click();
    await page.getByTestId('create-book-submit').click();
    await expect(page.getByText('Book could not be created: Your plan allows 3 books.').first()).toBeVisible();
    await expect(page).toHaveURL(/\/create-book$/);
    await expect(page.getByLabel('Book title')).toHaveValue('One too many');
    await expect(page.getByTestId('create-book-submit')).toBeEnabled();
  });

  test('a PDF book says what is missing or refused before anything is sent', async ({ page }) => {
    await openForm(page);
    await page.getByLabel('Book title').fill('From paper');
    await page.getByTestId('create-book-from-pdf').click();
    await page.getByTestId('create-book-submit').click();
    await expect(page.getByText('Choose a PDF to upload.').first()).toBeVisible();
    await page.getByTestId('pdf-file-input').setInputFiles(png('photo.png'));
    await expect(page.getByText('Choose a PDF (up to 10 MiB)')).toBeVisible();
    await page.getByTestId('pdf-source-link').click();
    await page.getByTestId('create-book-submit').click();
    await expect(page.getByText('Paste a link to a PDF.').first()).toBeVisible();
  });

  test('a PDF import shows its progress and a failed one can be tried again', async ({ page }) => {
    const answers = [{ status: 'EXTRACTING', progress: 40 }, { status: 'FAILED', errorCode: 'NO_TEXT' }];
    const json = (body, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) });
    await page.route('**/api/v1/accounts/smoke-personal/files/import-url', (route) => route.fulfill(json({ id: 'f1', name: 'b.pdf', documentType: 'PDF', status: 'READY' }, 201)));
    await page.route(/\/files\/[^/]+\/execute$/, (route) => route.fulfill(json({ executionId: 'e1', status: 'QUEUED' }, 202)));
    await page.route(/\/files\/[^/]+\/executions\/e1$/, (route) => route.fulfill(json({ executionId: 'e1', ...answers.shift() })));
    await openForm(page);
    await page.getByLabel('Book title').fill('From paper');
    await page.getByTestId('create-book-from-pdf').click();
    await page.getByTestId('pdf-source-link').click();
    await page.getByTestId('pdf-url-input').fill('https://example.com/b.pdf');
    await page.getByTestId('create-book-submit').click();
    await expect(page.getByTestId('create-book-submit')).toBeDisabled();
    await expect(page.getByTestId('pdf-import-status')).toHaveText('Reading pages… 40%', { timeout: 10_000 });
    await expect(page.getByText('The PDF could not be turned into a book (NO_TEXT).').first()).toBeVisible({ timeout: 10_000 });
    await expect(page.getByTestId('pdf-import-status')).toHaveCount(0);
    await expect(page.getByTestId('pdf-url-input')).toHaveValue('https://example.com/b.pdf');
    await expect(page.getByTestId('create-book-submit')).toBeEnabled();
  });

  test('Skip goes to the books and Back goes to the page before', async ({ page }) => {
    await openForm(page);
    await page.getByRole('button', { name: 'Skip for now' }).click();
    await expect(page).toHaveURL(/\/books$/);
    await page.goto('/notifications', { waitUntil: 'domcontentloaded' });
    await openForm(page);
    await page.getByRole('button', { name: 'Back', exact: true }).click();
    await expect(page).toHaveURL(/\/notifications$/);
  });
});
