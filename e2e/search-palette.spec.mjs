// Search from anywhere with Ctrl K: pages, actions, recent books, and titles through the real rules.
import { test, expect } from '@playwright/test';
import { useBookAccount } from './helpers/book-account.mjs';

test.describe('Search palette', () => {
  test.skip(process.env.PLAYWRIGHT_USE_EMULATOR !== 'true', 'Needs the Firebase emulators.');
  const account = useBookAccount('search-palette', [
    { id: 'old', title: 'Harbour notes', day: 1 },
    { id: 'tides', title: 'How tides work', day: 9, chapters: [{ id: 'c1', title: 'The Moon pulls', pages: [{ id: 'p1', name: 'Gravity and the sea' }] }] },
    { id: 'stars', title: 'Naming the stars', day: 5 },
    { id: 'shared', title: 'A shared garden', day: 7, shared: true },
  ]);
  const palette = (page) => page.getByTestId('search-palette');
  const input = (page) => page.getByTestId('search-palette-input');
  const openPalette = async (page) => {
    await expect(page.getByTestId('header-page-name')).toBeVisible();
    await page.keyboard.press('Control+k');
    await expect(palette(page)).toBeVisible();
  };
  const options = (page) => palette(page).getByRole('option');

  test.beforeEach(async ({ page }) => { await account.signIn(page); });

  test('opens and closes with the keyboard and gives the focus back', async ({ page }) => {
    const button = page.locator('aside').getByRole('button', { name: 'Search', exact: true });
    await expect(button).toHaveText('SearchCtrl K');
    await expect(page.locator('header').getByRole('textbox')).toHaveCount(0);
    await button.click();
    await expect(input(page)).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(button).toBeFocused();
    const field = page.locator('textarea').first();
    await field.fill('A half written idea');
    await page.keyboard.press('Control+k');
    await expect(input(page)).toBeFocused();
    await expect(palette(page).getByText('Recent books')).toBeVisible();
    // Newest first, shared books included.
    await expect(options(page).nth(0)).toContainText('How tides work');
    await expect(options(page).nth(1)).toContainText('A shared garden');
    await expect(options(page).nth(2)).toContainText('Naming the stars');
    await expect(palette(page).getByText('Harbour notes')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(palette(page)).toHaveCount(0);
    await expect(field).toBeFocused();
    await expect(field).toHaveValue('A half written idea');
    await page.keyboard.press('Control+k');
    await expect(palette(page)).toBeVisible();
    await page.keyboard.press('Control+k');
    await expect(palette(page)).toHaveCount(0);
  });

  test('finds books, chapters and pages, and opens them', async ({ page }) => {
    await openPalette(page);
    await input(page).fill('gravity');
    await expect(options(page)).toHaveCount(1);
    await expect(options(page).first()).toContainText('in The Moon pulls · How tides work');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(new RegExp(`/book/${account.idOf('tides')}\\?chapter=c1&page=p1`));

    await page.goto('/books');
    await openPalette(page);
    await input(page).fill('shared');
    await expect(options(page).first()).toHaveAttribute('aria-selected', 'true');
    await expect(options(page).first()).toContainText('A shared garden');
    await input(page).fill('zzzz');
    await expect(page.getByTestId('search-palette-status')).toHaveText('No results for “zzzz”.');
  });

  test('moves with the arrow keys, goes to pages and runs actions', async ({ page }) => {
    await openPalette(page);
    await input(page).fill('my fi');
    await expect(options(page)).toHaveText(['My files']);
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/files$/);

    await openPalette(page);
    await input(page).fill('theme');
    await expect(options(page)).toHaveText(['Switch to Dark theme', 'Switch to Matrix theme']);
    await page.keyboard.press('ArrowDown');
    await expect(options(page).nth(1)).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('Enter');
    await expect(page.locator('html')).toHaveClass(/theme-matrix/);

    await openPalette(page);
    await input(page).fill('create new');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/create-book$/);
  });

  test('offers enterprise pages and actions only where the person has them', async ({ page }) => {
    await page.keyboard.press('Control+k');
    await expect(palette(page).getByText('Invite user')).toHaveCount(0);
    await expect(palette(page).getByText('Chatbots')).toHaveCount(0);
    await page.keyboard.press('Escape');

    let role = 'OWNER';
    await page.route('**/api/v1/me', (route) => route.fulfill({ json: {
      user: { id: 'me', status: 'ACTIVE', systemRole: 'USER' },
      accounts: [{ id: 'team', type: 'ENTERPRISE', name: 'Team', slug: 'team', role, accountStatus: 'ACTIVE', membershipStatus: 'ACTIVE' }],
    } }));
    await page.route('**/api/v1/accounts/team/**', (route) => route.fulfill({ json: /members|invitations/.test(route.request().url())
      ? [] : { items: [], page: { number: 1, size: 100, totalItems: 0, totalPages: 0 } } }));
    await page.goto('/v2/enterprise-home?accountId=team');
    await expect(page.getByRole('navigation', { name: 'Enterprise navigation' }).getByText('Chatbots')).toBeVisible();
    await openPalette(page);
    await input(page).fill('invite');
    await page.getByTestId('search-palette-action-invite').click();
    await expect(page).toHaveURL(/administration\?accountId=team/);
    await expect(page.getByRole('dialog', { name: 'Invite a registered user' })).toBeVisible();
    // A dialog in front keeps the palette closed.
    await page.keyboard.press('Control+k');
    await expect(palette(page)).toHaveCount(0);
    await page.keyboard.press('Escape');

    role = 'MEMBER';
    await page.goto('/v2/enterprise-home?accountId=team');
    await expect(page.getByRole('navigation', { name: 'Enterprise navigation' }).getByText('Knowledge Base')).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Enterprise navigation' }).getByText('Chatbots')).toHaveCount(0);
    await page.keyboard.press('Control+k');
    await expect(palette(page).getByText('Knowledge Base')).toBeVisible();
    await expect(palette(page).getByText('Invite user')).toHaveCount(0);
    await expect(palette(page).getByText('New collection')).toHaveCount(0);
  });

  test('the Search button stays in the collapsed sidebar and under the logo on a phone', async ({ page }) => {
    const button = page.locator('aside').getByRole('button', { name: 'Search', exact: true });
    const above = async (upper, lower) => {
      const [top, bottom] = [await upper.boundingBox(), await lower.boundingBox()];
      expect(top.y + top.height).toBeLessThanOrEqual(bottom.y);
      return top;
    };
    const open = await above(button, page.locator('aside').getByRole('link', { name: 'Dashboard', exact: true }));
    expect(open.height).toBe((await page.locator('aside').getByRole('link', { name: 'Books', exact: true }).boundingBox()).height);
    await page.getByRole('button', { name: 'Collapse sidebar' }).click();
    await expect(button).toHaveText('');
    await expect(button).toHaveAttribute('title', 'Search (Ctrl K)');
    await button.click();
    await expect(palette(page)).toBeVisible();
    await page.keyboard.press('Escape');

    // The page name has room, also at the narrowest width with a sidebar.
    for (const width of [1024, 768]) {
      await page.setViewportSize({ width, height: 800 });
      expect(await page.getByTestId('header-page-name').evaluate((name) => name.scrollWidth <= name.clientWidth), String(width)).toBe(true);
    }

    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('button', { name: 'Open personal navigation' }).click();
    const drawer = page.getByTestId('sidebar-search').filter({ visible: true });
    expect((await above(drawer, page.getByRole('navigation', { name: 'Personal navigation' }).getByRole('link', { name: 'Dashboard', exact: true }))).height).toBeGreaterThanOrEqual(44);
    await drawer.click();
    await expect(palette(page)).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Personal navigation' })).toHaveCount(0);
  });

  test('leaves Ctrl K to the editor while typing on a page', async ({ page }) => {
    await page.goto(`/book/${account.idOf('tides')}?chapter=c1&page=p1`);
    const editor = page.locator('.bn-editor').first();
    await editor.click();
    await page.keyboard.press('Control+k');
    await expect(palette(page)).toHaveCount(0);
    await page.getByRole('link', { name: 'Books', exact: true }).first().focus();
    await page.keyboard.press('Control+k');
    await expect(palette(page)).toBeVisible();
  });

  test('fills the screen on a phone', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByTestId('phone-search').click();
    await expect(input(page)).toBeFocused();
    expect(await palette(page).boundingBox()).toEqual({ x: 0, y: 0, width: 390, height: 844 });
    await page.getByRole('button', { name: 'Close search' }).click();
    await expect(palette(page)).toHaveCount(0);
  });
});
