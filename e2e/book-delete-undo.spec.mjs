// Deleting a book hides it at once and deletes it seven seconds later, so it can be undone.
import { test, expect } from '@playwright/test';
import { readDoc, writeDoc } from './helpers/emulator-admin.mjs';
import { useBookAccount } from './helpers/book-account.mjs';

test.describe('Undo after deleting a book', () => {
  test.skip(process.env.PLAYWRIGHT_USE_EMULATOR !== 'true', 'Needs the Firebase emulators.');
  test.setTimeout(60_000);
  const chapters = [{ id: 'c1', title: 'One', pages: [{ id: 'p1', name: 'First' }] }];
  const account = useBookAccount('delete-undo', [
    { id: 'a', title: 'Harbour notes', day: 3, chapters }, { id: 'b', title: 'How tides work', day: 2, chapters }, { id: 'c', title: 'Naming the stars', day: 1 },
  ]);
  const card = (page, id) => page.getByTestId(`book-card-${account.idOf(id)}`);
  const message = (page, id) => page.getByTestId(`undo-message-${account.idOf(id)}`);
  const stored = (id) => readDoc(`books/${account.idOf(id)}`);
  const remove = async (page, id) => {
    await page.getByTestId(`book-card-menu-${account.idOf(id)}`).click();
    await page.getByTestId('book-card-delete').click();
    await page.getByTestId('book-delete-confirm').click();
    await expect(card(page, id)).toHaveCount(0);
    await expect(message(page, id)).toBeVisible();
  };

  test.beforeEach(async ({ page }) => {
    await account.signIn(page);
    await page.goto('/books');
    await expect(card(page, 'a')).toBeVisible();
  });

  test('Undo brings the book back and nothing is deleted', async ({ page }) => {
    await expect(page.getByTestId('library-tab-owned')).toContainText('3');
    await remove(page, 'a');
    await expect(page.getByTestId('library-tab-owned')).toContainText('2');
    await expect(page.getByRole('status').filter({ hasText: '“Harbour notes” deleted' })).toBeVisible();
    await page.getByTestId(`undo-${account.idOf('a')}`).click();
    await expect(card(page, 'a')).toBeVisible();
    await expect(message(page, 'a')).toHaveCount(0);
    await page.waitForTimeout(7500);
    expect(await stored('a')).toBeTruthy();
    await expect(card(page, 'a')).toBeVisible();
  });

  test('two books keep their own time, and moving through the app deletes them once', async ({ page }) => {
    await remove(page, 'a');
    await page.waitForTimeout(2000);
    await remove(page, 'b');
    expect(await stored('a')).toBeTruthy();
    // Moving inside the app, without a reload.
    await page.getByRole('link', { name: 'Dashboard', exact: true }).first().click();
    await expect(page.getByTestId('continue-writing').locator('li a')).toHaveText([/Naming the stars/]);
    await expect(message(page, 'a')).toHaveCount(0, { timeout: 8000 });
    await expect(message(page, 'b')).toBeVisible();
    await expect.poll(() => stored('a'), { timeout: 8000 }).toBeNull();
    await expect.poll(() => stored('b'), { timeout: 10_000 }).toBeNull();
    await expect.poll(async () => (await readDoc(`users/${account.uid}`)).accessibleBookIds.map((book) => book.title), { timeout: 8000 }).toEqual(['Naming the stars']);
    await page.getByRole('link', { name: 'Books', exact: true }).first().click();
    await expect(card(page, 'c')).toBeVisible();
    await expect(page.getByTestId('library-grid').locator('article')).toHaveCount(1);
  });

  test('time stands still while the message is pointed at', async ({ page }) => {
    await remove(page, 'a');
    await message(page, 'a').hover();
    await page.waitForTimeout(8500);
    await expect(message(page, 'a')).toBeVisible();
    expect(await stored('a')).toBeTruthy();
    await page.mouse.move(2, 2);
    await page.getByTestId(`undo-${account.idOf('a')}`).focus();
    await page.waitForTimeout(7500);
    await expect(message(page, 'a')).toBeVisible();
    await page.keyboard.press('Enter');
    await expect(card(page, 'a')).toBeVisible();
  });

  test('a reload, or opening the book, keeps it', async ({ page }) => {
    await remove(page, 'a');
    await page.reload();
    await expect(card(page, 'a')).toBeVisible();
    await page.waitForTimeout(7500);
    expect(await stored('a')).toBeTruthy();

    await card(page, 'b').getByRole('link').click();
    await expect(page).toHaveURL(/\/book\//);
    await page.goBack();
    await remove(page, 'b');
    await page.goForward();
    await expect(page.getByText('“How tides work” was not deleted', { exact: true }).first()).toBeVisible();
    await expect(message(page, 'b')).toHaveCount(0);
    expect(await stored('b')).toBeTruthy();
  });

  test('a delete that fails brings the book back with the error', async ({ page }) => {
    await remove(page, 'a');
    // The rules refuse the delete once someone else owns the book.
    await writeDoc(`books/${account.idOf('a')}`, { babyName: 'Harbour notes', ownerId: 'someone-else', members: { 'someone-else': 'Owner' }, isPublic: false });
    await expect(page.getByText('Failed to delete the book. Please try again.', { exact: true }).first()).toBeVisible({ timeout: 15_000 });
    await expect(card(page, 'a')).toBeVisible();
    expect(await stored('a')).toBeTruthy();
  });

  test('signing out keeps the book', async ({ page }) => {
    await remove(page, 'a');
    await page.getByRole('button', { name: 'Open profile menu' }).click();
    await page.getByRole('menuitem', { name: 'Sign out' }).click();
    await expect(page).not.toHaveURL(/\/books/);
    await page.waitForTimeout(7500);
    expect(await stored('a')).toBeTruthy();
  });
});
