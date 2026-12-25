import { test, expect } from '@playwright/test';
import {
  bookDoc, ids, image, mediaPath, openAlbum, seedMixed, signIn, toast, uid, useAssetAccount,
} from './helpers/asset-registry.mjs';
import { listObjects, readDoc, writeDoc } from './helpers/emulator-admin.mjs';

// An album's first photo becomes its cover by itself, so changing the cover must never delete that photo.
test.describe('Asset Registry covers', () => {
  test.skip(process.env.PLAYWRIGHT_USE_EMULATOR !== 'true', 'Needs the Firebase emulators.');
  test.setTimeout(90_000);
  useAssetAccount();

  const fileNames = async (folder) => (await listObjects(folder)).map((path) => path.split('/').pop().replace(/^(cover_)?\d+_/, '')).sort();
  const photos = (albumId) => fileNames(mediaPath(albumId, 'image', ''));
  const covers = (albumId) => fileNames(`${uid}/albums/${albumId}/`);
  const editDialog = async (page) => {
    await page.getByRole('button', { name: 'Edit asset details' }).click();
    return page.getByRole('dialog', { name: 'Edit Assets' });
  };
  const save = async (page, dialog) => {
    await dialog.getByRole('button', { name: 'Save Changes' }).click();
    await expect(toast(page, 'Asset updated successfully.')).toBeVisible();
    await expect(dialog).toBeHidden();
  };

  test('changing the cover keeps the photo that was the cover, and cleans up an unused uploaded cover', async ({ page }) => {
    await seedMixed();
    await writeDoc(`books/${ids.mixed}`, bookDoc('Coast photos'));
    await signIn(page);
    await openAlbum(page, ids.mixed, 'Coast photos');
    for (const name of ['first-cover.png', 'second-cover.png']) {
      const dialog = await editDialog(page);
      await dialog.locator('input[type="file"]').setInputFiles(image(name));
      await expect(dialog.getByRole('img', { name: 'Cover preview' })).toBeVisible();
      await save(page, dialog);
      expect((await readDoc(`albums/${ids.mixed}`)).coverImage).toContain(name);
    }
    expect(await photos(ids.mixed)).toEqual(['one.png', 'two.png']);
    expect(await covers(ids.mixed)).toEqual(['second-cover.png']);
  });
});
