import { test, expect } from '@playwright/test';
import { revealPageClipAction } from './helpers/page-actions.mjs';

const email = process.env.PLAYWRIGHT_EMAIL || '';
const password = process.env.PLAYWRIGHT_PASSWORD || '';

const login = async (page) => {
  await page.goto('/login');
  await page.getByPlaceholder(/email address/i).fill(email);
  await page.getByPlaceholder(/password/i).fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
};

test.describe('Movies workspace smoke', () => {
  test.beforeEach(async ({ page }) => {
    test.skip(!email || !password, 'Set PLAYWRIGHT_EMAIL and PLAYWRIGHT_PASSWORD to run Movies smoke coverage.');
    await login(page);
  });

  test('renders either the empty state or the Movies landing shell', async ({ page }) => {
    await page.goto('/movies');

    const emptyState = page.getByTestId('movies-empty-state');
    const landingShell = page.getByTestId('movies-landing-shell');

    if (await emptyState.count()) {
      await expect(emptyState).toBeVisible();
      return;
    }

    await expect(landingShell).toBeVisible();
    await expect(page.getByRole('button', { name: /create new movie/i })).toBeVisible();
    await expect(page.getByText(/movie library/i)).toBeVisible();
  });

  test('opens the create movie modal from the landing page', async ({ page }) => {
    await page.goto('/movies');

    const emptyState = page.getByTestId('movies-empty-state');
    test.skip(await emptyState.count(), 'No books were available for Movies workspace coverage.');

    await page.getByTestId('movies-create-new').click();
    await expect(page.getByTestId('movies-create-dialog')).toBeVisible();
    await expect(page.getByRole('button', { name: /open movie workspace/i })).toBeVisible();
  });

  test('opens playback and editing from a library that defers clip lookup', async ({ page }) => {
    const clipLookupRequests = [];
    page.on('request', request => {
      if (new URL(request.url()).pathname.includes('/api/v1/videos/books/')) {
        clipLookupRequests.push(request.url());
      }
    });
    await page.goto('/movies');

    const emptyState = page.getByTestId('movies-empty-state');
    test.skip(await emptyState.count(), 'No books were available for Movies workspace coverage.');

    const firstMovieCard = page.locator('[data-testid^="movies-book-card-"]').first();
    test.skip(!(await firstMovieCard.count()), 'No movie card was available for Movies workspace coverage.');

    await expect(firstMovieCard).toBeEnabled();
    expect(clipLookupRequests).toHaveLength(0);
    await expect(page.getByTestId('movies-landing-shell').locator('video')).toHaveCount(0);
    await firstMovieCard.click();
    await expect(page.getByTestId('movies-sequence-player')).toBeVisible();
    await page.getByRole('button', { name: 'Movie library', exact: true }).click();
    await firstMovieCard.locator('xpath=ancestor::article').getByRole('button', { name: /^Edit movie/ }).click();
    await expect(page.getByTestId('movies-right-inspector')).toBeVisible();
    await expect(page.getByTestId('movies-inspector-prompt')).toBeVisible();
    await expect(page.getByTestId('movies-inspector-render')).toBeVisible();
    await expect(page.getByRole('button', { name: /prompt help/i })).toBeVisible();
    await expect(page.getByTestId('movies-page-strip')).toBeVisible();
    await expect(page.getByTestId('movies-pages-left')).toBeVisible();
    await expect(page.getByTestId('movies-pages-right')).toBeVisible();
    await page.getByRole('button', { name: 'Movie preview' }).click();
    await expect(page.getByTestId('movies-sequence-player')).toBeVisible();
  });

  test('shows the page-level create video entry when a book page is open', async ({ page }) => {
    await page.goto('/books');

    const firstBookLink = page.locator('a[href^="/book/"]').first();
    test.skip(!(await firstBookLink.count()), 'No visible book card was available for smoke coverage.');

    await firstBookLink.click();
    await page.getByRole('button', { name: 'Edit', exact: true }).click();
    await page.getByTestId('view-pages-btn').click();
    await expect(await revealPageClipAction(page)).toBeVisible();
  });
});
