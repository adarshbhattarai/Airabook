/**
 * The public home page: where its buttons lead, the tour, the three themes and the phone layout.
 * The signed-in checks run only against the emulators; the rest needs just the dev server.
 */
import { test, expect } from '@playwright/test';
import { mockPersonalWorkspaceAccess } from './helpers/personal-workspace.mjs';

const email = process.env.PLAYWRIGHT_EMAIL || '';
const password = process.env.PLAYWRIGHT_PASSWORD || '';
const tour = (page) => page.getByTestId('home-tour');
const video = (page) => tour(page).locator('video');
const clips = (page) => {
  const asked = [];
  page.on('request', (request) => { const name = request.url().match(/\/home\/tour-(\w+)\.mp4/)?.[1]; if (name && !asked.includes(name)) asked.push(name); });
  return asked;
};
const useTheme = (page, theme) => page.addInitScript((value) => localStorage.setItem('airabook-theme', value), theme);

test.describe('Home page', () => {
  test('says what Airabook is and leads to pages that exist', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle('Airabook - Write your story');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Write the book you keep talking about.');
    const target = (name, root = page) => root.getByRole('link', { name, exact: true });
    const header = page.getByTestId('home-header');
    await expect(target('Log in', header)).toHaveAttribute('href', '/v2/login');
    await expect(target('Start writing', header)).toHaveAttribute('href', '/v2/personal-signup');
    await expect(target('Start writing free')).toHaveAttribute('href', '/v2/login');
    for (const plan of ['Creator', 'Pro', 'Premium']) await expect(target(`Choose ${plan}`)).toHaveAttribute('href', '/billing');
    for (const link of await target('Request a workspace').all()) await expect(link).toHaveAttribute('href', '/v2/enterprise-signup');
    await expect(target('Aira’s story')).toHaveAttribute('href', '/aira');
    for (const link of await page.locator('a[href^="#"]').all()) await expect(page.locator(await link.getAttribute('href'))).toHaveCount(1);
  });

  test('the chat box looks like the dashboard, and a visitor who sends is asked to sign in', async ({ page }) => {
    await page.goto('/');
    const box = page.getByTestId('home-chat');
    expect(await box.evaluate((form) => Number(getComputedStyle(form, '::before').opacity))).toBeGreaterThan(0);
    await expect(box.getByRole('tab', { name: 'Chat view' })).toHaveAttribute('aria-selected', 'true');
    await expect(box.getByRole('tab', { name: /Creator\+ plans/ })).toBeDisabled();
    const send = page.getByTestId('home-start');
    await expect(send).toBeDisabled();
    await page.getByRole('button', { name: 'A cookbook for college students' }).click();
    await expect(page.getByLabel('Message Aira')).toHaveValue('A cookbook for college students');
    await send.click();
    await expect(page).toHaveURL(/\/v2\/login$/);
    await page.goto('/');
    await page.getByLabel('Message Aira').fill('A book about my garden');
    await page.getByLabel('Message Aira').press('Enter');
    await expect(page).toHaveURL(/\/v2\/login$/);
    await page.goto('/');
    await page.getByTestId('home-surprise').click();
    await expect(page).toHaveURL(/\/v2\/login$/);
  });

  test('the tour fetches a clip only when it is shown, and can be paused and moved', async ({ page }) => {
    const asked = clips(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await video(page).scrollIntoViewIfNeeded();
    await expect.poll(() => asked).toEqual(['create']);
    expect(await video(page).evaluate((element) => [element.playbackRate, element.muted, element.playsInline])).toEqual([0.5, true, true]);

    await tour(page).getByRole('button', { name: 'Movie' }).click();
    await expect(tour(page).getByRole('button', { name: 'Movie' })).toHaveAttribute('aria-pressed', 'true');
    await expect(video(page)).toHaveAttribute('src', '/home/tour-movie.mp4');
    await expect.poll(() => asked).toEqual(['create', 'movie']);

    await page.getByTestId('home-tour-toggle').click();
    await expect(page.getByRole('button', { name: 'Play the tour' })).toBeVisible();
    expect(await video(page).evaluate((element) => element.paused)).toBe(true);
    await page.getByRole('button', { name: 'Play the tour' }).click();
    await expect.poll(() => video(page).evaluate((element) => element.paused)).toBe(false);

    await page.locator('#pricing').scrollIntoViewIfNeeded();
    await expect.poll(() => video(page).evaluate((element) => element.paused)).toBe(true);
    await expect(page.getByTestId('home-tour-toggle')).toHaveAccessibleName('Pause the tour');
  });

  test('the tour goes to the next scene by itself and starts again after the last', async ({ page }) => {
    await page.goto('/');
    await tour(page).getByRole('button', { name: 'Website chatbot' }).click();
    await expect(video(page)).toHaveAttribute('src', '/home/tour-chatbot.mp4');
    await video(page).dispatchEvent('ended');
    await expect(video(page)).toHaveAttribute('src', '/home/tour-create.mp4');
    await video(page).dispatchEvent('ended');
    await expect(video(page)).toHaveAttribute('src', '/home/tour-write.mp4');
  });

  test('with reduced motion the tour waits for the visitor', async ({ page }) => {
    const asked = clips(page);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await video(page).scrollIntoViewIfNeeded();
    await expect(page.getByRole('button', { name: 'Play the tour' })).toBeVisible();
    await page.waitForTimeout(500);
    expect(asked).toEqual([]);
  });

  for (const theme of ['light', 'dark', 'matrix']) {
    test(`the ${theme} theme shows its own pictures and fits a phone`, async ({ page }) => {
      const broken = [];
      page.on('response', (response) => { if (/^\/(home|brand)\//.test(new URL(response.url()).pathname) && response.status() >= 400) broken.push(response.url()); });
      await useTheme(page, theme);
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto('/');
      const pictures = page.locator(`img[src$="-${theme}.webp"]`);
      await expect(pictures).toHaveCount(6);
      for (const picture of await pictures.all()) {
        await picture.scrollIntoViewIfNeeded();
        await expect.poll(() => picture.evaluate((image) => image.naturalWidth)).toBeGreaterThan(0);
      }
      expect(broken).toEqual([]);
      await page.evaluate(() => window.scrollTo(500, 0));
      expect(await page.evaluate(() => [window.scrollX, document.documentElement.scrollWidth])).toEqual([0, 390]);
    });
  }

  test('the family letter and the parents’ words are on Aira’s page', async ({ page }) => {
    await page.goto('/aira');
    for (const name of ['A Timeless Gift for Your Child', 'A Living, Breathing Smart Book', 'Words from the Authors', "Mommy's Note", "Daddy's Dedication"]) await expect(page.getByRole('heading', { name })).toHaveCount(1);
  });

  test.describe('signed in', () => {
    test.skip(process.env.PLAYWRIGHT_USE_EMULATOR !== 'true' || !email || !password, 'Runs only against the emulators.');

    test('the idea goes to the dashboard and the header knows who is there', async ({ page }) => {
      await mockPersonalWorkspaceAccess(page);
      await page.goto('/login');
      await page.getByLabel('Email address').fill(email);
      await page.getByLabel('Password', { exact: true }).fill(password);
      await page.locator('form button[type="submit"]').click();
      await page.waitForURL('**/dashboard');
      // The prompt is stopped before it reaches an AI service.
      await page.route('**/api/v1/**', (route) => (route.request().method() === 'POST' ? route.abort() : route.fallback()));

      await page.goto('/');
      const header = page.getByTestId('home-header');
      await expect(header.getByRole('link', { name: 'Dashboard' })).toHaveAttribute('href', '/dashboard');
      await expect(header.getByRole('link', { name: 'Log in' })).toHaveCount(0);
      await expect(page.getByRole('link', { name: 'Start writing free' })).toHaveAttribute('href', '/dashboard');
      await page.getByLabel('Message Aira').fill('A book about my garden');
      await page.getByTestId('home-start').click();
      await expect(page).toHaveURL(/\/dashboard$/);
      await expect(page.getByText('A book about my garden').first()).toBeVisible();

      await page.goto('/');
      await header.getByRole('button', { name: 'Logout' }).click();
      await expect(header.getByRole('link', { name: 'Log in' })).toBeVisible();
    });
  });
});
