import { test, expect } from '@playwright/test';
import { listObjects, readDoc } from './helpers/emulator-admin.mjs';
import { mockPayment, plans, useBillingUser } from './helpers/billing-user.mjs';

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

test.describe('Settings and usage', () => {
  test.skip(process.env.PLAYWRIGHT_USE_EMULATOR !== 'true', 'Needs the Firebase emulators.');
  const { uid, signIn } = useBillingUser('settings-demo-user');
  const main = (page) => page.getByRole('main').last();
  const nameField = (page) => page.getByPlaceholder('Your name');
  const about = (page) => page.getByPlaceholder('Describe your writing style', { exact: false });
  const saveButton = (page) => page.getByRole('button', { name: /^Save changes/ });
  const open = async (page) => {
    await page.goto('/settings', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Profile Settings' })).toBeVisible();
    await expect(nameField(page)).toHaveValue('Demo Writer');
  };

  test('every profile field is saved and still there after a reload', async ({ page }) => {
    await signIn(page, plans.free);
    await open(page);
    await expect(page.locator('input[type="email"]')).toHaveValue('settings-demo-user@airabook.dev');
    await expect(page.locator('input[type="email"]')).toBeDisabled();
    await expect(page.getByText('All changes saved')).toBeVisible();
    await expect(saveButton(page)).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Cancel' })).toBeDisabled();

    await nameField(page).fill('  Demo Author ');
    await about(page).fill('Short, calm stories.');
    await expect(page.getByText('20/200')).toBeVisible();
    await main(page).locator('select').nth(0).selectOption('Nepali');
    await main(page).locator('select').nth(1).selectOption('Korean');
    await expect(page.getByText('Unsaved changes').first()).toBeVisible();
    await saveButton(page).click();
    await expect(page.getByText('Profile updated').first()).toBeVisible();
    await expect(page.getByText('All changes saved')).toBeVisible();

    expect(await readDoc(`users/${uid}`)).toMatchObject({
      displayName: 'Demo Author',
      profile: { writingContext: 'Short, calm stories.', userSpeakingLanguage: 'Nepali', agentSpeakingLanguage: 'Korean' },
    });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(nameField(page)).toHaveValue('Demo Author');
    await expect(about(page)).toHaveValue('Short, calm stories.');
    await expect(main(page).locator('select').nth(0)).toHaveValue('Nepali');
    await expect(main(page).locator('select').nth(1)).toHaveValue('Korean');
  });

  test('Cancel puts everything back and an empty name is refused', async ({ page }) => {
    await signIn(page, plans.free);
    await open(page);
    await nameField(page).fill('Someone else');
    await about(page).fill('Changed');
    await page.getByRole('button', { name: 'Boy 1' }).click();
    await page.getByRole('button', { name: 'Cancel' }).click();
    await expect(nameField(page)).toHaveValue('Demo Writer');
    await expect(about(page)).toHaveValue('');
    await expect(page.getByAltText('Selected avatar')).toHaveCount(0);
    await expect(page.getByText('All changes saved')).toBeVisible();
    await nameField(page).fill('   ');
    await saveButton(page).click();
    await expect(page.getByText('Invalid display name').first()).toBeVisible();
    await nameField(page).fill('n'.repeat(60));
    await expect(page.getByText('50/50')).toBeVisible();
  });

  test('a preset avatar is shown and sent with the profile', async ({ page }) => {
    await signIn(page, plans.free);
    await open(page);
    await page.getByRole('button', { name: 'Girl 2' }).click();
    await expect(page.getByAltText('Selected avatar')).toHaveAttribute('src', '/avatars/girl2.png');
    const calls = await mockPayment(page, 'updateUserProfile', {});
    await saveButton(page).click();
    await expect(page.getByText('Profile updated').first()).toBeVisible();
    expect(calls[0]).toMatchObject({ displayName: 'Demo Writer', photoURL: '/avatars/girl2.png' });
  });

  test('a photo can be uploaded and saved, and a failed save keeps the changes', async ({ page }) => {
    await signIn(page, plans.free);
    await open(page);
    await main(page).locator('input[type="file"]').setInputFiles({ name: 'me.png', mimeType: 'image/png', buffer: png });
    await expect(page.getByText('Avatar uploaded').first()).toBeVisible();
    await expect(page.getByAltText('Selected avatar')).toHaveAttribute('src', /me\.png/);
    expect((await listObjects(`${uid}/avatars/`)).some((path) => path.endsWith('_me.png'))).toBe(true);
    const calls = await mockPayment(page, 'updateUserProfile', { error: { status: 'INTERNAL', message: 'Profiles are resting.' } });
    await saveButton(page).click();
    await expect(page.getByText('Profiles are resting.').first()).toBeVisible();
    expect(calls[0].photoURL).toContain('me.png');
    await expect(page.getByText('Unsaved changes').first()).toBeVisible();
    await expect(saveButton(page)).toBeEnabled();
  });

  test('a free account can open billing and refresh it', async ({ page }) => {
    await signIn(page, plans.free);
    await open(page);
    await expect(main(page).getByText('Upgrade to Creator, Pro, or Premium to unlock voice and more monthly credits.')).toBeVisible();
    await expect(main(page).getByText('Billing state: inactive', { exact: true })).toBeVisible();
    await expect(main(page).getByText('Credits: 120 · 150 included monthly', { exact: true })).toBeVisible();
    await mockPayment(page, 'refreshBillingState', {});
    await page.getByRole('button', { name: 'Refresh billing' }).click();
    await expect(page.getByText('Your latest billing state has been synced.').first()).toBeVisible();
    await page.getByRole('button', { name: 'Open billing' }).click();
    await expect(page).toHaveURL(/\/billing$/);
  });

  test('a paying account can manage its subscription', async ({ page }) => {
    await signIn(page, plans.pro);
    await open(page);
    await expect(main(page).getByText('Pro voice features are active on your account.')).toBeVisible();
    await expect(main(page).getByText('Billing state: active · Renews Jan 15, 2027', { exact: true })).toBeVisible();
    const { origin } = new URL(page.url());
    const answers = [{ error: { status: 'INTERNAL', message: 'The demo portal is closed.' } }, { url: `${origin}/books?demo-portal` }];
    const calls = await mockPayment(page, 'createBillingPortalSession', () => answers.shift());
    await page.getByRole('button', { name: 'Manage subscription' }).click();
    await expect(page.getByText('The demo portal is closed.').first()).toBeVisible();
    await page.getByRole('button', { name: 'Manage subscription' }).click();
    await page.waitForURL('**/books?demo-portal');
    expect(calls).toEqual([{ returnUrl: `${origin}/settings` }, { returnUrl: `${origin}/settings` }]);
  });

  test('the usage window shows the numbers, reloads each time, and says when it fails', async ({ page }) => {
    const answers = [
      { billing: { usedCreditsThisCycle: 1234, creditBalance: 5678 }, summary: { inputTokens: 91011, outputTokens: 1213, imagesGenerated: 14, imageOutputTokens: 1516, voiceSeconds: 90, ttsCharacters: 1718, cycleStart: '2026-12-01T12:00:00Z' } },
      { error: { status: 'INTERNAL', message: 'Usage is resting.' } },
    ];
    await mockPayment(page, 'getUsageSummary', () => answers.shift());
    await signIn(page, plans.free);
    await expect(page.getByRole('button', { name: /^Usage/ })).toContainText('120 cr');
    await page.getByRole('button', { name: /^Usage/ }).click();
    const dialog = page.getByRole('dialog', { name: 'Current usage' });
    for (const [label, value] of [
      ['Credits used', '1,234'], ['Credits left', '5,678'], ['Input tokens', '91,011'], ['Output tokens', '1,213'], ['Images generated', '14'],
      ['Image output tokens', '1,516'], ['Voice STT minutes', '1.5'], ['TTS characters', '1,718'], ['This cycle started', /12\/1\/2026/],
    ]) await expect(dialog.getByText(label, { exact: true }).locator('xpath=following-sibling::*[1]'), label).toHaveText(value);
    await dialog.getByRole('button', { name: 'Close' }).first().click();
    await expect(dialog).toHaveCount(0);
    await page.getByRole('button', { name: /^Usage/ }).click();
    await expect(dialog.getByText('Usage is resting.')).toBeVisible();
  });
});
