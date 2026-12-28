import { test, expect } from '@playwright/test';
import { mockPersonalWorkspaceAccess } from './helpers/personal-workspace.mjs';
import { mockFirebaseCallable } from './helpers/mock-firebase-callable.mjs';

const email = process.env.PLAYWRIGHT_EMAIL || '';
const password = process.env.PLAYWRIGHT_PASSWORD || '';
const invite = (n, bookTitle, ownerName) => ({ id: `n${n}`, inviteId: `invite-${n}`, bookTitle, ownerName, createdAt: '2026-12-20T09:00:00.000Z' });
const first = invite(1, 'River stories', 'Maya');
const second = invite(2, 'Star atlas', 'Noor');

const mockNotifications = async (page, { list, respond = () => ({ result: { ok: true } }) }) => {
  const calls = { list: [], respond: [] };
  await mockFirebaseCallable(page, 'listNotifications', (route) => {
    const { data } = route.request().postDataJSON();
    calls.list.push(data);
    return list(data);
  });
  await mockFirebaseCallable(page, 'respondCoAuthorInvite', (route) => {
    const { data } = route.request().postDataJSON();
    calls.respond.push(data);
    return respond(data);
  });
  return calls;
};

test.describe('Notifications page', () => {
  test.beforeEach(async ({ page }) => {
    test.skip(process.env.PLAYWRIGHT_USE_EMULATOR !== 'true', 'Uses the isolated Firebase emulators.');
    test.skip(!email || !password, 'Set PLAYWRIGHT_EMAIL and PLAYWRIGHT_PASSWORD to run notifications coverage.');
    await mockPersonalWorkspaceAccess(page);
    await page.goto('/login', { waitUntil: 'domcontentloaded' });
    await page.locator('input[type="email"]').fill(email);
    await page.locator('input[type="password"]').fill(password);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await page.waitForURL('**/dashboard', { timeout: 15_000 });
  });

  test('accepting and declining an invite sends the answer and removes it', async ({ page }) => {
    const calls = await mockNotifications(page, { list: () => ({ result: { notifications: [first, second] } }) });
    await page.goto('/notifications', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText('Maya invited you to co-author')).toBeVisible();
    await expect(page.getByText('River stories')).toBeVisible();
    await expect(page.getByText(/^Received .*2026/).first()).toBeVisible();

    await page.getByRole('button', { name: 'Accept' }).first().click();
    await expect(page.getByText('Invite accepted').first()).toBeVisible();
    await expect(page.getByText('River stories')).toHaveCount(0);
    await page.getByRole('button', { name: 'Decline' }).click();
    await expect(page.getByText('Invite declined').first()).toBeVisible();
    await expect(page.getByText('You are all caught up.')).toBeVisible();
    expect(calls.respond).toEqual([{ inviteId: 'invite-1', action: 'accept' }, { inviteId: 'invite-2', action: 'decline' }]);
  });

  test('an answer that fails keeps the invite and says why', async ({ page }) => {
    await mockNotifications(page, {
      list: () => ({ result: { notifications: [first] } }),
      respond: () => ({ error: { status: 'FAILED_PRECONDITION', message: 'This invite has expired.' } }),
    });
    await page.goto('/notifications', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Accept' }).click();
    await expect(page.getByText('Action failed').first()).toBeVisible();
    await expect(page.getByText('This invite has expired.').first()).toBeVisible();
    await expect(page.getByText('River stories')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Accept' })).toBeEnabled();
  });

  test('Load more adds the next page', async ({ page }) => {
    const calls = await mockNotifications(page, {
      list: ({ cursorId }) => ({ result: cursorId ? { notifications: [second] } : { notifications: [first], nextCursor: 'n1' } }),
    });
    await page.goto('/notifications', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Load more' }).click();
    await expect(page.getByText('Star atlas')).toBeVisible();
    await expect(page.getByText('River stories')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Load more' })).toHaveCount(0);
    expect(calls.list.at(-1)).toEqual({ pageSize: 25, cursorId: 'n1' });
  });

  test('the type and book filters are sent', async ({ page }) => {
    const calls = await mockNotifications(page, { list: () => ({ result: { notifications: [] } }) });
    await page.goto('/notifications', { waitUntil: 'domcontentloaded' });
    const [types, books] = [page.locator('select').nth(0), page.locator('select').nth(1)];
    await expect(types.locator('option')).toHaveText(['All types', 'Co-author invites']);
    await types.selectOption('coauthor_invite');
    await expect.poll(() => calls.list.at(-1)).toEqual({ pageSize: 25, type: 'coauthor_invite' });
    await expect(books.locator('option').nth(1)).toBeAttached();
    const bookId = await books.locator('option').nth(1).getAttribute('value');
    await books.selectOption(bookId);
    await expect.poll(() => calls.list.at(-1)).toEqual({ pageSize: 25, type: 'coauthor_invite', bookId });
  });

  test('a list that fails to load says so', async ({ page }) => {
    await mockNotifications(page, { list: () => ({ error: { status: 'INTERNAL', message: 'Notifications are resting.' } }) });
    await page.goto('/notifications', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText('Notifications are resting.').first()).toBeVisible();
  });
});
