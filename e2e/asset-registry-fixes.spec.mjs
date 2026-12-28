import { test, expect } from '@playwright/test';
import {
  bookDoc, ids, image, mediaInput, mediaPath, openAlbum, seedMixed, signIn, thumbnails, tile, toast, useAssetAccount,
} from './helpers/asset-registry.mjs';
import { listObjects, readDoc, writeDoc } from './helpers/emulator-admin.mjs';

// Problems found while the Asset Registry got its first tests.
test.describe('Asset Registry fixes', () => {
  test.skip(process.env.PLAYWRIGHT_USE_EMULATOR !== 'true', 'Needs the Firebase emulators.');
  test.setTimeout(60_000);
  useAssetAccount();

  const names = async (type) => (await listObjects(mediaPath(ids.mixed, type, ''))).map((path) => path.split('/').pop().replace(/^\d+_/, '')).sort();

  test('a photo uploaded next to a video opens and deletes itself, not the video', async ({ page }) => {
    await seedMixed();
    await writeDoc(`books/${ids.mixed}`, bookDoc('Coast photos'));
    await signIn(page);
    await openAlbum(page, ids.mixed, 'Coast photos');
    await mediaInput(page).setInputFiles(image('new.png'));
    await expect(thumbnails(page, 'image')).toHaveCount(3);

    const uploaded = thumbnails(page, 'image').nth(2);
    await uploaded.click({ force: true });
    await expect(page.getByText('3 / 4', { exact: true })).toBeVisible();
    await expect(page.locator('video[controls]')).toHaveCount(0);
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('video[controls]')).toBeVisible();
    await page.keyboard.press('Escape');

    await uploaded.hover({ force: true });
    await tile(page, uploaded).getByRole('button').last().click();
    await page.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true }).click();
    await expect(toast(page, 'Media deleted')).toBeVisible();
    await expect(thumbnails(page, 'image')).toHaveCount(2);
    expect(await names('video')).toEqual(['clip.mp4']);
    expect(await names('image')).toEqual(['one.png', 'two.png']);
  });

  test('uploads to an album that has no book', async ({ page }) => {
    await signIn(page);
    await openAlbum(page, ids.empty, 'Empty shelf');
    await mediaInput(page).setInputFiles(image('solo.png'));
    await expect(toast(page, '"solo.png" uploaded.')).toBeVisible();
    await expect(thumbnails(page, 'image')).toHaveCount(1);
    await expect(page.getByRole('button', { name: 'Upload media' })).toBeEnabled();
    await expect.poll(async () => (await readDoc(`albums/${ids.empty}`)).images.length, { timeout: 20_000 }).toBe(1);
  });

  test('an album that cannot be opened says so and leads back to the list', async ({ page }) => {
    await signIn(page);
    await page.goto('/media/album/does-not-exist');
    await expect(page.getByRole('heading', { name: 'This album could not be opened' })).toBeVisible();
    await page.getByRole('button', { name: 'Back to assets' }).click();
    await expect(page).toHaveURL(/\/media$/);
  });
});
