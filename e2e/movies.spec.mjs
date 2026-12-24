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
    await firstMovieCard.waitFor({ timeout: 15000 }).catch(() => {});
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

    // The library lists the last edited book first, which may have no pages, so prefer the seeded one.
    const seededBookId = process.env.PLAYWRIGHT_BOOK_ID || '';
    const firstBookLink = page.locator(`a[href^="/book/${seededBookId}"]`).first();
    await firstBookLink.waitFor({ timeout: 15000 }).catch(() => {});
    test.skip(!(await firstBookLink.count()), 'No visible book card was available for smoke coverage.');

    await firstBookLink.click();
    await page.getByRole('button', { name: 'Edit', exact: true }).click();
    await page.getByTestId('view-pages-btn').click();
    await expect(await revealPageClipAction(page)).toBeVisible();
  });
  test('book cards show the movie badge and open Movies from Generate or Watch', async ({ page }) => {
    // Answer the summary call so the test does not depend on which books already have clips.
    let summaryRequests = 0;
    let readyBookId = null;
    await page.route('**/api/v1/videos/book-summaries**', async (route) => {
      summaryRequests += 1;
      const ids = new URL(route.request().url()).searchParams.getAll('bookIds');
      readyBookId = ids[0] || null;
      const books = ids.map((bookId, index) => (index === 0
        ? { bookId, state: 'READY', readyPages: 2, activeClips: 0, reviewClips: 0, failedClips: 0, totalClips: 2 }
        : { bookId, state: 'NONE', readyPages: 0, activeClips: 0, reviewClips: 0, failedClips: 0, totalClips: 0 }));
      await route.fulfill({ json: { success: true, data: { books } } });
    });

    await page.goto('/books');
    const firstAction = page.locator('[data-testid^="book-card-movie-action-"]').first();
    await firstAction.waitFor({ timeout: 15000 }).catch(() => {});
    test.skip(!(await firstAction.count()), 'No book card was available for movie entry coverage.');
    await expect.poll(() => readyBookId).not.toBeNull();

    // One call covers every card.
    expect(summaryRequests).toBe(1);
    const readyBadge = page.getByTestId(`book-card-movie-badge-${readyBookId}`);
    await expect(readyBadge).toHaveText('Movie ready');
    const watch = page.getByTestId(`book-card-movie-action-${readyBookId}`);
    await expect(watch).toHaveText(/Watch movie/);

    const generate = page.locator('[data-testid^="book-card-movie-action-"]', { hasText: 'Generate movie' }).first();
    if (await generate.count()) {
      await generate.click();
      await expect(page).toHaveURL(/\/movies\?bookId=[^&]+&mode=edit/);
      await page.goBack();
    }

    await page.getByTestId(`book-card-menu-${readyBookId}`).click();
    await expect(page.getByTestId('book-card-movie-menu-item')).toHaveText('Watch movie');
    await page.getByTestId('book-card-movie-menu-item').click();
    await expect(page).toHaveURL(new RegExp(`/movies\\?bookId=${readyBookId}$`));
  });

  test('the book header offers Generate movie when the book has no movie', async ({ page }) => {
    await page.route('**/api/v1/videos/book-summaries**', (route) => {
      const [bookId] = new URL(route.request().url()).searchParams.getAll('bookIds');
      return route.fulfill({ json: { success: true, data: { books: [{ bookId, state: 'NONE', totalClips: 0 }] } } });
    });
    await page.goto('/books');
    const firstBookLink = page.locator('a[href^="/book/"]').first();
    await firstBookLink.waitFor({ timeout: 15000 }).catch(() => {});
    test.skip(!(await firstBookLink.count()), 'No visible book card was available for smoke coverage.');

    const href = await firstBookLink.getAttribute('href');
    const bookId = href.split('/')[2];
    await page.goto(`/book/${bookId}`);
    const button = page.getByTestId('book-movie-button');
    await expect(button).toBeVisible();
    await expect(button).toHaveAttribute('data-movie-state', 'none');
    await expect(button).toContainText('Generate movie');
    await button.click();
    await expect(page).toHaveURL(new RegExp(`/movies\\?bookId=${bookId}&mode=edit`));
  });
});
