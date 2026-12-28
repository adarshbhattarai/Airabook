// Focus mode hides everything around the page without restarting the editor.
import { test, expect } from '@playwright/test';
import { useBookAccount } from './helpers/book-account.mjs';

const pages = [{ id: 'p1', name: 'Gravity' }, { id: 'p2', name: 'Bulges' }];
const chapters = [{ id: 'c1', title: 'The Moon pulls', pages }];
const longNote = Array.from({ length: 30 }, (_, line) => `<p>Line ${line + 1} about how the sea follows the Moon every single day.</p>`).join('');

test.describe('Focus mode', () => {
  test.skip(process.env.PLAYWRIGHT_USE_EMULATOR !== 'true', 'Needs the Firebase emulators.');
  test.setTimeout(60_000);
  const account = useBookAccount('focus-mode', [
    { id: 'normal', title: 'How tides work', day: 4, chapters },
    { id: 'a4', title: 'Tides on A4', day: 3, layoutMode: 'a4', chapters: [{ id: 'c1', title: 'The Moon pulls', pages: [{ ...pages[0], note: longNote }, pages[1]] }] },
    { id: 'scrapbook', title: 'Tide scraps', day: 2, layoutMode: 'scrapbook', chapters },
  ]);
  const around = (page) => page.locator('.app-sidebar, .app-header, .book-chapters, .book-header, .book-assistant-panel, .book-assistant-launcher').filter({ visible: true });
  const exit = (page) => page.getByTestId('focus-mode-exit');
  const enter = (page) => page.getByTestId('focus-mode-enter');
  const editor = (page) => page.locator('[data-page-id="p1"] .bn-editor');
  const open = async (page, id = 'normal') => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await account.signIn(page);
    await page.goto(`/book/${account.idOf(id)}?chapter=c1&page=p1`);
    await expect(editor(page)).toBeVisible();
    await expect(enter(page)).toBeVisible();
  };

  test('hides the rest, keeps the typed text and brings back what was open', async ({ page }) => {
    await open(page);
    const assistant = page.getByRole('complementary', { name: 'Writing assistant' });
    await expect(assistant).toBeVisible();
    await editor(page).locator('.bn-inline-content').first().click();
    await page.keyboard.press('End');
    await page.keyboard.type(' One');
    await editor(page).evaluate((element) => { element.dataset.same = 'yes'; });

    await page.keyboard.press('Control+.');
    await expect(around(page)).toHaveCount(0);
    await expect(exit(page)).toBeVisible();
    await page.keyboard.type(' two');
    await expect(editor(page)).toHaveText('Gravity One two');
    await expect(page.locator('[data-page-id="p1"]').getByTestId('writing-save-status')).toContainText('Unsaved');
    await page.locator('[data-page-id="p1"] .editor-save-btn').last().click();
    await expect(page.locator('[data-page-id="p1"]').getByTestId('writing-save-status')).toContainText('Saved');

    // Escape leaves it from inside the text too, and the cursor stays.
    await editor(page).locator('.bn-inline-content').first().click();
    await page.keyboard.press('End');
    await page.keyboard.press('Escape');
    await expect(exit(page)).toHaveCount(0);
    await expect(assistant).toBeVisible();
    await expect(page.getByRole('region', { name: 'Book contents' })).toBeVisible();
    await page.keyboard.type(' three');
    await expect(editor(page)).toHaveText('Gravity One two three');
    await expect(editor(page)).toHaveAttribute('data-same', 'yes');
  });

  test('works from the keyboard, and a closed assistant stays closed', async ({ page }) => {
    await open(page);
    await page.getByRole('button', { name: 'Hide chapters' }).click();
    await page.getByRole('complementary', { name: 'Writing assistant' }).getByRole('button', { name: 'Close writing assistant' }).click();
    await expect(page.getByRole('button', { name: 'Open writing assistant' })).toBeVisible();
    await enter(page).focus();
    await expect(enter(page)).toHaveAttribute('title', 'Focus mode (Ctrl .)');
    await page.keyboard.press('Enter');
    await expect(exit(page)).toBeFocused();
    await expect(around(page)).toHaveCount(0);
    await page.keyboard.press('Enter');
    await expect(enter(page)).toBeFocused();
    await expect(page.getByRole('button', { name: 'Open writing assistant' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Book contents' })).toBeHidden();
  });

  test('Escape closes an open menu or dialog first', async ({ page }) => {
    await open(page);
    await page.keyboard.press('Control+.');
    await page.locator('[data-page-id="p1"]').getByRole('button', { name: 'More page options' }).click();
    await expect(page.getByRole('menu')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('menu')).toHaveCount(0);
    await expect(exit(page)).toBeVisible();
    await page.keyboard.press('Control+k');
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(exit(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(exit(page)).toHaveCount(0);
  });

  for (const layout of ['a4', 'scrapbook']) {
    test(`does not change how ${layout} text is laid out`, async ({ page }) => {
      await open(page, layout);
      const layoutOf = () => page.locator('[data-page-id="p1"]').evaluate((entry) => [
        document.querySelectorAll('.book-writing-page').length,
        entry.querySelector('.page-sheet').offsetWidth,
        ...[...entry.querySelectorAll('.bn-inline-content')].map((line) => line.offsetHeight),
      ]);
      await page.waitForTimeout(1500);
      const before = await layoutOf();
      await page.keyboard.press('Control+.');
      await expect(around(page)).toHaveCount(0);
      await page.waitForTimeout(1500);
      expect(await layoutOf()).toEqual(before);
      await exit(page).click();
      await expect(enter(page)).toBeVisible();
      await page.waitForTimeout(500);
      expect(await layoutOf()).toEqual(before);
    });
  }

  test('ends when the book is left, and is not offered on a phone or when reading', async ({ page }) => {
    await open(page);
    await page.keyboard.press('Control+.');
    await page.goBack();
    await expect(page.locator('.app-header').first()).toBeVisible();
    await page.goto(`/book/${account.idOf('normal')}/view?chapter=c1&page=p1`);
    await expect(page.getByRole('button', { name: 'Edit', exact: true }).first()).toBeVisible();
    await expect(enter(page)).toHaveCount(0);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/book/${account.idOf('normal')}?chapter=c1&page=p1`);
    await expect(editor(page)).toBeVisible();
    await expect(enter(page)).toBeHidden();
    await page.keyboard.press('Control+.');
    await expect(exit(page)).toBeHidden();
  });
});
