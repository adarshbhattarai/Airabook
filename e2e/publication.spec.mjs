// The public page of a published book or movie, opened without an account on the emulators.
// The pages are published by the real function, so each kind of page looks the way readers get it.
import { test, expect } from '@playwright/test';
import { createAuthUser, deleteAuthUser, deleteDoc, emulatorBucket, readDoc, uploadObject, writeDoc } from './helpers/emulator-admin.mjs';

const uid = `e2e-reader-${Date.now().toString(36)}`;
const bookId = `book-${uid}`;
const author = { uid, email: `${uid}@airabook.dev`, password: 'ReaderDemo2026' };
const image = (name) => `http://127.0.0.1:9199/v0/b/${emulatorBucket}/o/${encodeURIComponent(`${uid}/${bookId}/${name}`)}?alt=media`;
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

const callFunction = async (name, data) => {
  const session = await (await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake-api-key', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: author.email, password: author.password, returnSecureToken: true }),
  })).json();
  const response = await fetch(`http://127.0.0.1:5001/demo-project/us-central1/${name}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.idToken}` }, body: JSON.stringify({ data }),
  });
  const body = await response.json();
  if (!response.ok) throw new Error(JSON.stringify(body));
  return body.result;
};

const open = async (page, path = `/p/book_${bookId}`) => {
  await page.goto(path, { waitUntil: 'domcontentloaded' });
  return page.getByTestId('publication-reader');
};
const loaded = (locator) => locator.evaluateAll((items) => items.every((item) => item.complete && item.naturalWidth > 0));

test.describe('The public book page', () => {
  test.describe.configure({ mode: 'serial' });
  test.skip(process.env.PLAYWRIGHT_USE_EMULATOR !== 'true', 'Needs the Firebase emulators with Functions.');
  test.setTimeout(60_000);

  test.beforeAll(async () => {
    await createAuthUser(author);
    await writeDoc(`users/${uid}`, { uid, email: author.email, displayName: 'Demo Author', accessibleBookIds: [bookId] });
    await writeDoc(`books/${bookId}`, { ownerId: uid, babyName: 'A year by the sea', members: { [uid]: 'Owner', 'secret-coauthor': 'Co-author' }, isPublic: false, layoutMode: 'standard', chapterCount: 2 });
    await writeDoc(`books/${bookId}/chapters/c1`, { title: 'Winter', order: 'a' });
    await writeDoc(`books/${bookId}/chapters/c2`, { title: 'Summer', order: 'b' });
    await writeDoc(`books/${bookId}/chapters/c1/pages/p1`, { order: 'a', pageName: 'The first storm', type: 'standard',
      note: '<h2>Grey water</h2><p>The sea was loud.</p><ul><li>Wind</li></ul><blockquote>Hold on.</blockquote><p><a href="https://example.test/tides">Tide tables</a></p><p style="text-align:center;color:#ff0000">Centred words</p>' });
    await writeDoc(`books/${bookId}/chapters/c1/pages/p2`, { order: 'b', pageName: 'A quiet morning', type: 'journal', templateType: 'babyJournal',
      note: '<h1>A quiet morning</h1><p>We found a shell.</p>', media: [{ type: 'image', url: image('one.png') }] });
    await writeDoc(`books/${bookId}/chapters/c2/pages/p3`, { order: 'a', pageName: 'On A4', layoutMode: 'a4', note: '<p>An A4 page.</p>',
      media: [{ type: 'image', url: image('one.png') }, { type: 'image', url: image('two.png') }, { type: 'video', url: image('film.mp4') }] });
    await writeDoc(`books/${bookId}/chapters/c2/pages/p4`, { order: 'b', pageName: '', layoutMode: 'scrapbook', note: `<p>A scrapbook page.</p><img src="${image('two.png')}" alt="Two gulls">` });
    for (const name of ['one.png', 'two.png']) await uploadObject(`${uid}/${bookId}/${name}`, png, 'image/png');
    await writeDoc(`books/${bookId}/movieJobs/j1`, { pageId: 'p1', status: 'COMPLETED', storagePath: `renders/${bookId}/one.mp4`, previewUrl: 'https://signed.example/one', updatedAt: '2026-12-01T00:00:00Z' });
    await writeDoc(`books/${bookId}/movieJobs/j2`, { pageId: 'p2', status: 'COMPLETED', storagePath: `renders/${bookId}/two.mp4`, previewUrl: 'https://signed.example/two', updatedAt: '2026-12-01T00:00:00Z' });
    await callFunction('publishToDashboard', { bookId, kind: 'book', description: 'Twelve months on one beach.' });
    await callFunction('publishToDashboard', { bookId, kind: 'movie', description: '' });
  });

  test.afterAll(async () => {
    await deleteDoc(`books/${bookId}`);
    await deleteDoc(`users/${uid}`);
    await deleteAuthUser(uid);
  });

  test('a signed-out reader sees the title, author, length, description and page metadata', async ({ page }) => {
    const reader = await open(page);
    await expect(page.getByRole('heading', { level: 1, name: 'A year by the sea', exact: true })).toBeVisible();
    await expect(page.getByText('Book by Demo Author · 4 pages', { exact: true })).toBeVisible();
    await expect(page.getByText('Twelve months on one beach.', { exact: true })).toBeVisible();
    await expect(page).toHaveTitle('A year by the sea by Demo Author | Airabook');
    await expect(page.locator('meta[name="description"][content="Twelve months on one beach."]')).toHaveCount(1);
    await expect(reader.getByRole('heading', { name: 'The first storm' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Airabook', exact: true })).toHaveAttribute('href', '/');
    await expect(page.getByRole('link', { name: 'Make your own' })).toHaveAttribute('href', '/signup');
    await expect(page.getByRole('link', { name: 'Dashboard' })).toHaveCount(0);
    await expect(page.getByText('secret-coauthor')).toHaveCount(0);
  });

  test('the book font never holds up the page, and the home page does not load it', async ({ page }) => {
    // Google does not answer until the test lets it.
    let answer;
    const answered = new Promise((resolve) => { answer = resolve; });
    let asked = 0;
    await page.route(/fonts\.googleapis\.com.*Literata/, async (route) => {
      asked += 1;
      await answered;
      await route.fulfill({ contentType: 'text/css', body: "@font-face { font-family: 'Literata'; src: local('Arial'); }" });
    });
    await page.goto('/', { waitUntil: 'load' });
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    expect(asked).toBe(0);

    const reader = await open(page);
    await expect(reader.getByText('The sea was loud.')).toBeVisible();
    await expect.poll(() => asked).toBe(1);
    await expect.poll(() => page.evaluate(() => performance.getEntriesByName('first-contentful-paint').length)).toBe(1);
    await expect(reader.locator('.publication-page')).toHaveCSS('font-family', /^Literata, Georgia, serif$/);
    expect(await page.evaluate(() => [...document.fonts].some((font) => font.family === 'Literata'))).toBe(false);
    answer();
    await expect.poll(() => page.evaluate(() => [...document.fonts].some((font) => font.family === 'Literata'))).toBe(true);
  });

  test('page formatting is kept', async ({ page }) => {
    const reader = await open(page);
    await expect(reader.getByRole('heading', { name: 'Grey water' })).toBeVisible();
    await expect(reader.getByRole('listitem')).toHaveText('Wind');
    await expect(reader.locator('blockquote')).toHaveText('Hold on.');
    const link = reader.getByRole('link', { name: 'Tide tables' });
    await expect(link).toHaveAttribute('href', 'https://example.test/tides');
    await expect(link).toHaveAttribute('target', '_blank');
    await expect(link).toHaveAttribute('rel', 'noopener noreferrer nofollow ugc');
    await expect(reader.getByText('Centred words')).toHaveCSS('text-align', 'center');
    await expect(reader.getByText('Centred words')).toHaveCSS('color', 'rgb(255, 0, 0)');
  });

  test('pages turn in order, keep the page in the address, and the chapter list follows', async ({ page }) => {
    const reader = await open(page);
    const chapters = page.getByRole('navigation', { name: 'Chapters' });
    await expect(chapters.getByRole('button')).toHaveText(['Winter', 'Summer']);
    await expect(reader.getByText('Page 1 of 4', { exact: true })).toBeVisible();
    await expect(reader.getByRole('button', { name: 'Previous' })).toBeDisabled();
    await expect(chapters.getByRole('button', { name: 'Winter' })).toHaveAttribute('aria-current', 'true');
    for (const [number, words] of [[2, 'We found a shell.'], [3, 'An A4 page.'], [4, 'A scrapbook page.']]) {
      await reader.getByRole('button', { name: 'Next' }).click();
      await expect(reader.getByText(words)).toBeVisible();
      await expect(page).toHaveURL(new RegExp(`/p/book_${bookId}\\?page=${number}$`));
    }
    await expect(reader.getByRole('button', { name: 'Next' })).toBeDisabled();
    await expect(chapters.getByRole('button', { name: 'Summer' })).toHaveAttribute('aria-current', 'true');
    await reader.getByRole('button', { name: 'Previous' }).click();
    await expect(reader.getByText('An A4 page.')).toBeVisible();
    await chapters.getByRole('button', { name: 'Winter' }).click();
    await expect(reader.getByText('Page 1 of 4', { exact: true })).toBeVisible();
    await open(page, `/p/book_${bookId}?page=3`);
    await expect(reader.getByText('An A4 page.')).toBeVisible();
    await open(page, `/p/book_${bookId}?page=99`);
    await expect(reader.getByText('Page 4 of 4', { exact: true })).toBeVisible();
  });

  test('journal, A4 and scrapbook pages show their words and media', async ({ page }) => {
    const reader = await open(page, `/p/book_${bookId}?page=2`);
    await expect(reader.getByRole('heading', { name: 'A quiet morning' }).first()).toBeVisible();
    await expect(reader.locator('img')).toHaveCount(1);
    await expect.poll(() => loaded(reader.locator('img'))).toBe(true);
    await open(page, `/p/book_${bookId}?page=3`);
    await expect(reader.locator('img')).toHaveCount(2);
    await expect(reader.locator('video')).toHaveCount(1);
    await expect(reader.locator('video')).toHaveAttribute('controls', '');
    await expect(reader.locator('video')).toHaveAttribute('src', /film\.mp4/);
    await open(page, `/p/book_${bookId}?page=4`);
    await expect(reader.getByRole('img', { name: 'Two gulls' })).toBeVisible();
    await expect(reader.getByRole('heading')).toHaveCount(0);
  });

  test('the link can be copied without the page number', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await open(page, `/p/book_${bookId}?page=3`);
    await page.getByTestId('publication-copy-link').click();
    await expect(page.getByText('Link copied', { exact: true })).toBeVisible();
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(new URL(copied).pathname).toBe(`/p/book_${bookId}`);
    expect(new URL(copied).search).toBe('');
  });

  test('a movie shows its clips and plays the chosen one', async ({ page }) => {
    await open(page, `/p/movie_${bookId}`);
    await expect(page.getByText('Movie by Demo Author · 2 clips', { exact: true })).toBeVisible();
    const player = page.getByTestId('publication-player');
    await expect(player.getByRole('listitem')).toHaveCount(2);
    await expect(player.locator('video')).toHaveCount(0);
    await expect(player.getByRole('button', { name: 'Play movie' })).toBeEnabled();
    // There is no file behind these clips, so the player says so and offers another try.
    await player.getByRole('button', { name: /A quiet morning/ }).click();
    await expect(player.getByText('This clip could not play.')).toBeVisible();
    await expect(player.getByRole('button', { name: /A quiet morning/ })).toHaveAttribute('aria-current', 'true');
    await expect(player.getByRole('button', { name: 'Try again' })).toBeVisible();
  });

  test('a missing or private book says so and offers no link to copy', async ({ page }) => {
    await open(page, '/p/book_does-not-exist');
    await expect(page.getByTestId('publication-missing')).toContainText("This isn't public");
    await expect(page.getByTestId('publication-copy-link')).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Make your own' })).toBeVisible();
  });

  test('it fits a phone without sideways scrolling', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const reader = await open(page, `/p/book_${bookId}?page=3`);
    await expect(reader.getByText('An A4 page.')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  });

  for (const theme of ['light', 'dark', 'matrix']) {
    test(`it uses the reader's saved ${theme} theme`, async ({ page }) => {
      await page.addInitScript((value) => localStorage.setItem('airabook-theme', value), theme);
      await open(page);
      await expect(page.locator('html')).toHaveClass(new RegExp(`theme-${theme}`));
    });
  }

  test('making it private while someone reads replaces the page with the notice', async ({ page }) => {
    const reader = await open(page);
    await expect(reader.getByText('The sea was loud.')).toBeVisible();
    await callFunction('unpublishFromDashboard', { bookId, kind: 'book' });
    expect(await readDoc(`publications/book_${bookId}`)).toBeNull();
    await reader.getByRole('button', { name: 'Next' }).click();
    await reader.getByRole('button', { name: 'Next' }).click().catch(() => {});
    await expect(page.getByTestId('publication-missing')).toBeVisible();
  });
});
