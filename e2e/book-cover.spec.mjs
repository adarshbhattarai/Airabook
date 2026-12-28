import { test, expect } from '@playwright/test';
import { albumDoc, bookDoc, image, media, objectUrl, png, signIn, toast, uid, useAssetAccount } from './helpers/asset-registry.mjs';
import { deleteDoc, listObjects, readDoc, uploadObject, writeDoc } from './helpers/emulator-admin.mjs';

// The "Edit book details" window with the real updateBook function on the Firebase emulators.
test.describe('Book covers', () => {
  test.skip(process.env.PLAYWRIGHT_USE_EMULATOR !== 'true', 'Needs the Firebase emulators.');
  test.setTimeout(90_000);
  useAssetAccount();

  // Deleting a book cleans up its album and files a little later, so every test has a book of its own.
  let bookId;
  let photo;
  test.beforeEach(({}, info) => {
    bookId = `cover-book-${info.line}-${Date.now()}`;
    photo = media(bookId, 'image', 'one.png');
  });
  test.afterEach(() => deleteDoc(`books/${bookId}`));

  const uploadedPath = `${uid}/covers/1_own.png`;
  const book = () => readDoc(`books/${bookId}`);
  const covers = async () => (await listObjects(`${uid}/covers/`)).map((path) => path.split('/').pop().replace(/^\d+_/, '')).sort();
  /** A book with one photo in its album, and either that photo or an uploaded picture as its cover. */
  const openEdit = async (page, coverImageUrl) => {
    await uploadObject(photo.storagePath, png, 'image/png');
    await uploadObject(uploadedPath, png, 'image/png');
    await writeDoc(`albums/${bookId}`, albumDoc('Tides book', { type: 'book', bookId: bookId, images: [photo], mediaCount: 1, coverImage: coverImageUrl }));
    await writeDoc(`books/${bookId}`, bookDoc('Tides book', { coverImageUrl }));
    await writeDoc(`books/${bookId}/chapters/c1`, { title: 'One', order: 'a', pagesSummary: [] });
    await signIn(page);
    await page.goto(`/book/${bookId}`);
    await page.getByRole('button', { name: 'Edit book details' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('img', { name: 'Cover preview' })).toBeVisible();
    return dialog;
  };
  const save = (dialog) => dialog.getByRole('button', { name: 'Save Changes' }).click();
  const saved = (page) => expect(toast(page, 'Book updated successfully.')).toBeVisible({ timeout: 30_000 });

  test('renaming a book keeps its cover', async ({ page }) => {
    const dialog = await openEdit(page, objectUrl(uploadedPath));
    await dialog.getByLabel('Book Title').fill('Tides again');
    await dialog.getByLabel('Subtitle').fill('A year by the sea');
    await save(dialog);
    await saved(page);
    expect(await book()).toMatchObject({ babyName: 'Tides again', subtitle: 'A year by the sea', coverImageUrl: objectUrl(uploadedPath) });
    expect(await covers()).toEqual(['own.png']);
  });

  test('changing the cover keeps a photo that was the cover, and cleans up an unused uploaded cover', async ({ page }) => {
    const dialog = await openEdit(page, photo.url);
    await dialog.locator('input[type="file"]').setInputFiles(image('new.png'));
    await save(dialog);
    await saved(page);
    expect((await book()).coverImageUrl).toContain('new.png');
    expect((await readDoc(`albums/${bookId}`)).coverImage).toContain('new.png');
    expect(await listObjects(photo.storagePath)).toEqual([photo.storagePath]);

    await page.getByRole('button', { name: 'Edit book details' }).click();
    await page.getByRole('dialog').locator('input[type="file"]').setInputFiles(image('newer.png'));
    await save(page.getByRole('dialog'));
    await expect.poll(async () => (await book()).coverImageUrl).toContain('newer.png');
    await expect.poll(covers).toEqual(['newer.png', 'own.png']);
  });

  test('removing the cover clears it and deletes the uploaded file', async ({ page }) => {
    const dialog = await openEdit(page, objectUrl(uploadedPath));
    await dialog.getByTitle('Remove image').click();
    await save(dialog);
    await saved(page);
    expect((await book()).coverImageUrl).toBeNull();
    expect((await readDoc(`albums/${bookId}`)).coverImage).toBeNull();
    expect(await covers()).toEqual([]);
  });

  test('a save from an earlier version of the page keeps the cover', async ({ page }) => {
    await page.route('**/updateBook', async (route) => {
      if (route.request().method() === 'OPTIONS') return route.continue();
      const { data } = route.request().postDataJSON();
      return route.continue({ postData: JSON.stringify({ data: { ...data, coverImageUrl: null } }) });
    });
    const dialog = await openEdit(page, objectUrl(uploadedPath));
    await dialog.getByLabel('Book Title').fill('Tides again');
    await save(dialog);
    await saved(page);
    expect(await book()).toMatchObject({ babyName: 'Tides again', coverImageUrl: objectUrl(uploadedPath) });
    expect(await covers()).toEqual(['own.png']);
  });

  test('says so when the server saved the details but does not know the safe cover change yet', async ({ page }) => {
    let sent = null;
    await page.route('**/updateBook', async (route) => {
      if (route.request().method() === 'OPTIONS') return route.continue();
      sent = route.request().postDataJSON().data;
      return route.fulfill({ json: { result: { success: true } }, headers: { 'Access-Control-Allow-Origin': '*' } });
    });
    const dialog = await openEdit(page, objectUrl(uploadedPath));
    await dialog.getByTitle('Remove image').click();
    await save(dialog);
    await expect(toast(page, 'Cover not changed')).toBeVisible();
    expect(sent).toMatchObject({ bookId: bookId, newCoverImageUrl: null });
    expect(sent).not.toHaveProperty('coverImageUrl');
  });
});
