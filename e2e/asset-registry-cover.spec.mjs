import { test, expect } from '@playwright/test';
import {
  albumDoc, bookDoc, ids, image, mediaInput, mediaPath, openAlbum, seedMixed, signIn, toast, uid, useAssetAccount,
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
  test('renaming an album right after its first upload keeps the photo and the cover', async ({ page }) => {
    await signIn(page);
    await openAlbum(page, ids.empty, 'Empty shelf');
    await mediaInput(page).setInputFiles(image('first.png'));
    await expect.poll(async () => (await readDoc(`albums/${ids.empty}`)).coverImage, { timeout: 40_000 }).toContain('first.png');
    const dialog = await editDialog(page);
    await dialog.getByLabel('Asset Name').fill('Full shelf');
    await save(page, dialog);
    const album = await readDoc(`albums/${ids.empty}`);
    expect(album.name).toBe('Full shelf');
    expect(album.coverImage).toContain('first.png');
    expect(await photos(ids.empty)).toEqual(['first.png']);
  });

  test('removing the cover of an album without a book clears it and keeps its photos', async ({ page }) => {
    await seedMixed();
    await signIn(page);
    await openAlbum(page, ids.mixed, 'Coast photos');
    let dialog = await editDialog(page);
    await dialog.getByRole('button', { name: 'Remove cover' }).click();
    await save(page, dialog);
    expect((await readDoc(`albums/${ids.mixed}`)).coverImage).toBeNull();
    expect((await readDoc(`users/${uid}`)).accessibleAlbums.find((album) => album.id === ids.mixed).coverImage).toBeNull();
    expect(await photos(ids.mixed)).toEqual(['one.png', 'two.png']);
    dialog = await editDialog(page);
    await expect(dialog.getByRole('img', { name: 'Cover preview' })).toHaveCount(0);
  });

  test('changes the cover of an album without a book and keeps its photos', async ({ page }) => {
    await seedMixed();
    await signIn(page);
    await openAlbum(page, ids.mixed, 'Coast photos');
    const dialog = await editDialog(page);
    await dialog.locator('input[type="file"]').setInputFiles(image('own-cover.png'));
    await expect(dialog.getByRole('img', { name: 'Cover preview' })).toBeVisible();
    await save(page, dialog);
    expect((await readDoc(`albums/${ids.mixed}`)).coverImage).toContain('own-cover.png');
    expect(await photos(ids.mixed)).toEqual(['one.png', 'two.png']);
  });

  test('says so when the server saved the name but does not know the safe cover change yet', async ({ page }) => {
    await writeDoc(`albums/${ids.empty}`, albumDoc('Empty shelf', { coverImage: 'https://images.example/cover.png' }));
    let sent = null;
    await page.route('**/updateAlbum', async (route) => {
      if (route.request().method() === 'OPTIONS') return route.continue();
      sent = route.request().postDataJSON().data;
      return route.fulfill({ json: { result: { success: true } }, headers: { 'Access-Control-Allow-Origin': '*' } });
    });
    await signIn(page);
    await openAlbum(page, ids.empty, 'Empty shelf');
    const dialog = await editDialog(page);
    await dialog.getByLabel('Asset Name').fill('Full shelf');
    await dialog.getByRole('button', { name: 'Remove cover' }).click();
    await dialog.getByRole('button', { name: 'Save Changes' }).click();
    await expect(toast(page, 'Cover not changed')).toBeVisible();
    await expect(page.getByRole('heading', { level: 1, name: 'Full shelf' })).toBeVisible();
    // Servers that delete the old cover file act on `coverImage`, so the page must not send it.
    expect(sent).toEqual({ albumId: ids.empty, name: 'Full shelf', newCoverImage: null });
  });
});
