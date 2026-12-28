// The books edited last on the empty Dashboard, read through the real rules.
import { test, expect } from '@playwright/test';
import { writeDoc } from './helpers/emulator-admin.mjs';
import { useBookAccount } from './helpers/book-account.mjs';

test.describe('Continue writing', () => {
  test.skip(process.env.PLAYWRIGHT_USE_EMULATOR !== 'true', 'Needs the Firebase emulators.');
  const account = useBookAccount('continue-writing', [
    { id: 'old', title: 'Harbour notes', day: 1 },
    { id: 'tides', title: 'How tides work', day: 9, chapters: [{ id: 'c1', title: 'The Moon pulls', pages: [{ id: 'p1', name: 'Gravity' }] }] },
    { id: 'stars', title: 'Naming the stars', day: 5 },
    { id: 'shared', title: 'A shared garden', day: 7, shared: true },
  ]);
  const section = (page) => page.getByTestId('continue-writing');

  test('lists the last three books, own and shared, and opens one', async ({ page }) => {
    await account.signIn(page);
    await expect(section(page).locator('li a')).toHaveText([/How tides work.*Edited Nov 9/, /A shared garden.*Edited Nov 7/, /Naming the stars.*Edited Nov 5/]);
    await expect(page.getByRole('heading', { name: 'Try an idea' })).toBeVisible();
    await page.getByTestId(`continue-writing-${account.idOf('tides')}`).click();
    await expect(page).toHaveURL(new RegExp(`/book/${account.idOf('tides')}`));
    await page.goto('/dashboard');
    await section(page).getByRole('link', { name: 'All books' }).click();
    await expect(page).toHaveURL(/\/books$/);
  });

  test('leaves when a chat starts', async ({ page }) => {
    await account.signIn(page);
    await expect(section(page).locator('li a')).toHaveCount(3);
    await page.route(/(airabookaiStream|\/api\/v1\/ai\/|chat)/, (route) => (['fetch', 'xhr'].includes(route.request().resourceType()) ? route.abort() : route.continue()));
    await page.locator('textarea').first().fill('A book about tides');
    await page.keyboard.press('Enter');
    await expect(page.getByText('A book about tides', { exact: true }).first()).toBeVisible();
    await expect(section(page)).toHaveCount(0);
  });

  test('is not shown without books', async ({ page }) => {
    await writeDoc(`users/${account.uid}`, { uid: account.uid, displayName: 'Book Tester', accessibleBookIds: [], accessibleAlbums: [], billing: { planTier: 'creator', planLabel: 'Creator QA', creditBalance: 150 } });
    await account.signIn(page);
    await expect(page.getByRole('heading', { name: 'Try an idea' })).toBeVisible();
    await expect(section(page)).toHaveCount(0);
  });
});
