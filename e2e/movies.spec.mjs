import { test, expect } from '@playwright/test';
import { revealPageClipAction } from './helpers/page-actions.mjs';

const email = process.env.PLAYWRIGHT_EMAIL || '';
const password = process.env.PLAYWRIGHT_PASSWORD || '';

const login = async (page) => {
  await page.goto('/login');
  await page.getByPlaceholder(/email address/i).fill(email);
  await page.getByPlaceholder(/password/i).fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  // Opening another page before sign-in finishes would cancel it.
  await page.waitForURL((url) => !url.pathname.includes('login'), { timeout: 20000 });
};

/** Answers the summary call, so a test does not depend on which books already have movies. */
const mockSummaries = (page, summary) => page.route('**/api/v1/videos/book-summaries**', (route) => {
  const books = new URL(route.request().url()).searchParams.getAll('bookIds').map(summary);
  return route.fulfill({ json: { success: true, data: { books } } });
});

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
    // Where a movie can also start from an idea, the books are one tab further.
    const fromBook = page.getByTestId('movies-create-tab-book');
    if (await fromBook.count()) await fromBook.click();
    await expect(page.getByRole('button', { name: /open movie workspace/i })).toBeVisible();
  });

  test('the library opens a book without asking for the clips of every book', async ({ page }) => {
    const clipLookupRequests = [];
    page.on('request', request => {
      if (new URL(request.url()).pathname.includes('/api/v1/videos/books/')) {
        clipLookupRequests.push(request.url());
      }
    });
    await mockSummaries(page, (bookId) => ({ bookId, state: 'READY', readyPages: 1, totalClips: 1, movies: [], unfinishedMovie: null }));
    await page.goto('/movies');

    const emptyState = page.getByTestId('movies-empty-state');
    test.skip(await emptyState.count(), 'No books were available for Movies workspace coverage.');

    const firstMovieCard = page.locator('[data-testid^="movies-book-card-"]').first();
    await firstMovieCard.waitFor({ timeout: 15000 }).catch(() => {});
    test.skip(!(await firstMovieCard.count()), 'No movie card was available for Movies workspace coverage.');

    // Page clips alone are not a movie, so the card offers to make one and Edit opens the clips.
    await expect(firstMovieCard).toHaveText('Generate movie');
    expect(clipLookupRequests).toHaveLength(0);
    await expect(page.getByTestId('movies-landing-shell').locator('video')).toHaveCount(0);
    await page.locator('[data-testid^="movies-book-edit-"]').first().click();
    await expect(page.getByTestId('movies-right-inspector')).toBeVisible();
    await expect(page.getByTestId('movies-inspector-prompt')).toBeVisible();
    await expect(page.getByTestId('movies-inspector-render')).toBeVisible();
    await expect(page.getByRole('button', { name: /prompt help/i })).toBeVisible();
    await expect(page.getByTestId('movies-page-strip')).toBeVisible();
    await expect(page.getByTestId('movies-pages-left')).toBeVisible();
    await expect(page.getByTestId('movies-pages-right')).toBeVisible();
    await page.getByRole('button', { name: 'Movie preview' }).click();
    await expect(page.getByTestId('movies-sequence-player')).toBeVisible();
    await page.getByRole('button', { name: 'Movie library', exact: true }).click();
    await firstMovieCard.click();
    await expect(page).toHaveURL(/\/movies\?bookId=[^&]+&(create=video|mode=edit)/);
  });

  test('a finished movie plays in a panel from the library, the book list and the book page', async ({ page }) => {
    await page.route('https://media.test/**', (route) => route.abort());
    await mockSummaries(page, (bookId) => ({
      bookId, state: 'NONE', totalClips: 0, unfinishedMovie: null,
      movies: [
        { movieId: 'mov_2', title: 'The short', outputType: 'SHORT', status: 'COMPLETED', aspect: '9:16', durationMs: 33_000, videoUrl: 'https://media.test/2.mp4', own: true },
        { movieId: 'mov_1', title: 'The long one', outputType: 'MOVIE', status: 'COMPLETED', aspect: '16:9', durationMs: 300_000, videoUrl: 'https://media.test/1.mp4', own: false },
      ],
    }));
    await page.goto('/movies');
    const card = page.locator('[data-testid^="movies-book-card-"]').first();
    await card.waitFor({ timeout: 15000 }).catch(() => {});
    test.skip(!(await card.count()), 'No movie card was available for Movies workspace coverage.');
    const bookId = (await card.getAttribute('data-testid')).replace('movies-book-card-', '');
    const panel = page.getByTestId('movie-watch-dialog');

    await expect(card).toHaveAccessibleName(/^Play movie: /);
    await card.click();
    await expect(panel).toContainText('The short');
    await expect(page).toHaveURL(/\/movies$/);
    // The file is not there, so the panel says so and asks for a fresh link.
    const renewed = page.waitForRequest(/book-summaries/);
    await page.getByTestId('movie-watch-error').getByRole('button', { name: 'Try again' }).click();
    await renewed;
    // Someone else made the second movie, so it has no Edit.
    await page.getByTestId('movie-watch-pick-mov_1').click();
    await expect(panel.getByRole('heading')).toHaveText('The long one');
    await expect(page.getByTestId('movie-watch-edit')).toHaveCount(0);
    await page.getByTestId('movie-watch-close').click();
    await expect(panel).toHaveCount(0);
    await page.getByTestId(`movies-book-edit-${bookId}`).click();
    await expect(page).toHaveURL(new RegExp(`/movies/${bookId}/mov_2\\?edit=1$`));

    await page.goto('/books');
    await page.locator('[data-testid^="book-card-movie-action-"]').first().click();
    await expect(panel).toBeVisible();

    await page.goto(`/book/${bookId}/view`);
    await expect(page.getByTestId('book-movie-button')).toContainText('Watch movie');
    await page.getByTestId('book-movie-button').click();
    await expect(panel).toContainText('The short');
    await page.getByTestId('movie-watch-create').click();
    await expect(page).toHaveURL(new RegExp(`/movies\\?bookId=${bookId}&(create=video|mode=edit)`));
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
  test('book cards show the movie badge and lead to Generate or Watch', async ({ page }) => {
    // Answer the summary call so the test does not depend on which books already have clips.
    let summaryRequests = 0;
    let readyBookId = null;
    await page.route('**/api/v1/videos/book-summaries**', async (route) => {
      summaryRequests += 1;
      const ids = new URL(route.request().url()).searchParams.getAll('bookIds');
      readyBookId = ids[0] || null;
      const books = ids.map((bookId, index) => (index === 0
        ? { bookId, state: 'NONE', movies: [{ movieId: 'mov_1', title: 'Shapes', outputType: 'MOVIE', durationMs: 60_000, videoUrl: 'https://media.test/1.mp4', own: true }] }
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
      await expect(page).toHaveURL(/\/movies\?bookId=[^&]+&(create=video|mode=edit)/);
      await page.goBack();
    }

    await page.getByTestId(`book-card-menu-${readyBookId}`).click();
    await expect(page.getByTestId('book-card-movie-menu-item')).toHaveText('Watch movie');
    await page.getByTestId('book-card-movie-menu-item').click();
    await expect(page.getByTestId('movie-watch-dialog')).toContainText('Shapes');
  });

  test('the reading page offers Generate movie when the book has no movie', async ({ page }) => {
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
    await page.goto(`/book/${bookId}/view`);
    const button = page.getByTestId('book-movie-button');
    await expect(button).toBeVisible();
    await expect(button).toHaveAttribute('data-movie-state', 'none');
    await expect(button).toContainText('Generate movie');
    await button.click();
    await expect(page).toHaveURL(new RegExp(`/movies\\?bookId=${bookId}&(create=video|mode=edit)`));
  });
});
