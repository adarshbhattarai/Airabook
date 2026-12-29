import { test, expect } from '@playwright/test';
import {
  albumCard, albumDoc, albumTitle, bookDoc, ids, image, listHeading, mediaInput, mediaPath, menuItem, objectUrl,
  openAlbum, openAlbumMenu, otherUid, seedMixed, seedUser, signIn, summary, thumbnails, tile, toast, uid,
  useAssetAccount,
} from './helpers/asset-registry.mjs';
import { listObjects, readDoc, writeDoc } from './helpers/emulator-admin.mjs';

// The Asset Registry on the Firebase emulators, with the real album functions, rules and Storage triggers.
test.describe('Asset Registry', () => {
  test.skip(process.env.PLAYWRIGHT_USE_EMULATOR !== 'true', 'Needs the Firebase emulators.');
  test.setTimeout(60_000);
  useAssetAccount();

  test('lists albums with their counts and opens one from the card or its menu', async ({ page }) => {
    await seedMixed();
    await signIn(page);
    await page.goto('/media');
    await expect(listHeading(page)).toBeVisible();
    await expect(page.getByText('Browse and manage photo and video assets attached to your books.')).toBeVisible();
    await expect(albumCard(page, 'Coast photos')).toContainText('3 items');
    await expect(albumCard(page, 'Tides book')).toContainText('1 item');
    await expect(albumCard(page, 'Empty shelf')).toContainText('No media yet');
    await expect(page.getByRole('img', { name: 'Coast photos' })).toBeVisible();
    await expect(page.getByText(/Free tier/)).toHaveCount(0);

    await albumTitle(page, 'Coast photos').click();
    await expect(page).toHaveURL(new RegExp(`/media/album/${ids.mixed}$`));
    await page.getByRole('button', { name: 'Back to assets' }).click();
    await expect(page).toHaveURL(/\/media$/);
    await openAlbumMenu(page, 'Empty shelf');
    await menuItem(page, 'Open').click();
    await expect(page).toHaveURL(new RegExp(`/media/album/${ids.empty}$`));
  });

  test('with no albums, points to the dashboard', async ({ page }) => {
    await seedUser([]);
    await signIn(page);
    await page.goto('/media');
    await expect(page.getByRole('heading', { name: 'No assets yet' })).toBeVisible();
    await page.getByRole('button', { name: 'Go to Dashboard' }).click();
    await expect(page).toHaveURL(/\/dashboard/);
  });

  test('creates an album with a cover, which can be removed and chosen again', async ({ page }) => {
    await signIn(page);
    await page.goto('/media');
    await page.getByRole('button', { name: 'Create new asset' }).click();
    const dialog = page.getByRole('dialog', { name: 'Create new asset' });
    await expect(dialog.getByRole('button', { name: 'Create Asset', exact: true })).toBeDisabled();
    const cover = dialog.locator('input[type="file"]');
    await expect(cover).toHaveAttribute('accept', 'image/*');
    await cover.setInputFiles(image('cover.png'));
    await expect(dialog.getByRole('img', { name: 'Cover preview' })).toBeVisible();
    await dialog.getByRole('button', { name: 'Remove cover' }).click();
    await expect(dialog.getByRole('img', { name: 'Cover preview' })).toHaveCount(0);
    await cover.setInputFiles(image('cover.png'));

    await dialog.getByLabel('Asset Name').fill('  Summer trip ');
    await dialog.getByRole('button', { name: 'Create Asset', exact: true }).click();
    await expect(toast(page, 'Asset "Summer trip" created successfully.')).toBeVisible();
    await expect(dialog).toBeHidden();
    await expect(albumTitle(page, 'Summer trip')).toHaveCount(1);

    const created = (await readDoc(`users/${uid}`)).accessibleAlbums.find((album) => album.name === 'Summer trip');
    expect(await readDoc(`albums/${created.id}`)).toMatchObject({ name: 'Summer trip', type: 'custom', accessPermission: { ownerId: uid } });
    expect(await listObjects(`${uid}/covers/`)).toHaveLength(1);
  });

  test('cancelling create saves nothing, and a failed create keeps the form open', async ({ page }) => {
    await signIn(page);
    await page.goto('/media');
    await page.getByRole('button', { name: 'Create new asset' }).click();
    const dialog = page.getByRole('dialog', { name: 'Create new asset' });
    await dialog.getByLabel('Asset Name').fill('Never saved');
    await page.route('**/us-central1/createAlbum', (route) => route.abort());
    await dialog.getByRole('button', { name: 'Create Asset', exact: true }).click();
    await expect(toast(page, 'Error')).toBeVisible();
    await expect(dialog.getByLabel('Asset Name')).toHaveValue('Never saved');
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toBeHidden();
    await expect(albumTitle(page, 'Never saved')).toHaveCount(0);
  });

  test('free accounts see their album count and are stopped at ten', async ({ page }) => {
    const nine = Array.from({ length: 9 }, (_, index) => summary(`free-${index}`, `Free album ${index + 1}`));
    await seedUser(nine, 'free');
    await signIn(page);
    await page.goto('/media');
    await expect(page.getByText('Free tier custom asset albums: 9/10')).toBeVisible();
    await page.getByRole('button', { name: 'Create new asset' }).click();
    await expect(page.getByText('Free tier limit: 9/10 custom asset albums.')).toBeVisible();
    await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();

    await seedUser([...nine, summary('free-9', 'Free album 10')], 'free');
    await expect(page.getByText('Free tier custom asset albums: 10/10')).toBeVisible();
    await page.getByRole('button', { name: 'Create new asset' }).click();
    await expect(toast(page, 'Asset limit reached')).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('deletes an album from the list only after confirming, and explains a refusal', async ({ page }) => {
    await writeDoc(`books/${ids.book}`, bookDoc('Tides book'));
    await writeDoc(`albums/${ids.book}`, albumDoc('Tides book', { type: 'book', bookId: ids.book }));
    await signIn(page);
    await page.goto('/media');
    const dialog = page.getByRole('dialog');

    await openAlbumMenu(page, 'Tides book');
    await menuItem(page, 'Delete').click();
    await expect(dialog.getByRole('heading', { name: 'Delete assets?' })).toBeVisible();
    await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
    await expect(toast(page, 'Delete failed')).toBeVisible();
    await expect(page.getByText(/its book still exists/).first()).toBeVisible();
    await expect(albumTitle(page, 'Tides book')).toBeVisible();

    await openAlbumMenu(page, 'Empty shelf');
    await menuItem(page, 'Delete').click();
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toBeHidden();
    expect(await readDoc(`albums/${ids.empty}`)).not.toBeNull();

    await openAlbumMenu(page, 'Empty shelf');
    await menuItem(page, 'Delete').click();
    await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
    await expect(toast(page, 'Assets deleted')).toBeVisible();
    await expect(albumTitle(page, 'Empty shelf')).toHaveCount(0);
    expect(await readDoc(`albums/${ids.empty}`)).toBeNull();
  });

  test('uploads several photos and a video to a book album, which are stored and filed into it', async ({ page }) => {
    await writeDoc(`books/${ids.uploads}`, bookDoc('Empty shelf'));
    await writeDoc(`albums/${ids.uploads}`, albumDoc('Empty shelf'));
    await signIn(page);
    await openAlbum(page, ids.uploads, 'Empty shelf');
    await expect(page.getByRole('heading', { name: 'No Media Yet' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Upload media' })).toHaveCount(2);
    await expect(mediaInput(page)).toHaveAttribute('accept', 'image/*,video/*');

    await mediaInput(page).setInputFiles([
      image('first.png'), { ...image('second.jpg'), mimeType: 'image/jpeg' },
      { name: 'waves.mp4', mimeType: 'video/mp4', buffer: Buffer.from('not a real video') },
    ]);
    await expect(toast(page, '"waves.mp4" uploaded.')).toBeVisible();
    await expect(thumbnails(page, 'image')).toHaveCount(2);
    await expect(page.getByRole('heading', { name: 'Images' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Videos' })).toBeVisible();
    await expect(page.getByText('3 items')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Upload media' })).toBeEnabled();
    expect(await listObjects(mediaPath(ids.uploads, 'image', ''))).toHaveLength(2);
    expect(await listObjects(mediaPath(ids.uploads, 'video', ''))).toHaveLength(1);
    await expect.poll(async () => {
      const album = await readDoc(`albums/${ids.uploads}`);
      return [album.images.length, album.videos.length];
    }, { timeout: 20_000 }).toEqual([2, 1]);
  });

  test('a refused upload says so and leaves the album as it was', async ({ page }) => {
    await writeDoc(`books/${ids.refused}`, bookDoc('Empty shelf'));
    await writeDoc(`albums/${ids.refused}`, albumDoc('Empty shelf'));
    await signIn(page);
    await openAlbum(page, ids.refused, 'Empty shelf');
    await page.route(/127\.0\.0\.1:9199|localhost:9199/, (route) => route.fulfill({
      status: route.request().method() === 'OPTIONS' ? 200 : 403,
      headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': route.request().headers()['access-control-request-headers'] || '*' },
      json: { error: { code: 403, message: 'Permission denied.' } },
    }));
    await mediaInput(page).setInputFiles(image('refused.png'));
    await expect(toast(page, 'Upload Error')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'No Media Yet' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Upload media' }).first()).toBeEnabled();
  });

  test('previews photos and videos with buttons and keys, and closes in three ways', async ({ page }) => {
    await seedMixed();
    await signIn(page);
    await openAlbum(page, ids.mixed, 'Coast photos');
    const position = (text) => page.getByText(text, { exact: true });
    await thumbnails(page, 'image').first().click({ force: true });
    await expect(position('1 / 3')).toBeVisible();
    await page.keyboard.press('ArrowRight');
    await expect(position('2 / 3')).toBeVisible();
    await page.keyboard.press('ArrowRight');
    await expect(position('3 / 3')).toBeVisible();
    await expect(page.locator('video[controls]')).toBeVisible();
    await page.keyboard.press('ArrowRight');
    await expect(position('1 / 3')).toBeVisible();
    await page.keyboard.press('ArrowLeft');
    await expect(position('3 / 3')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(position('3 / 3')).toHaveCount(0);
    await expect(page.locator('video[controls]')).toHaveCount(0);

    await thumbnails(page, 'image').nth(1).click({ force: true });
    await expect(position('2 / 3')).toBeVisible();
    await page.mouse.click(400, 8);
    await expect(position('2 / 3')).toHaveCount(0);
  });

  test('deletes one photo or video only after confirming', async ({ page }) => {
    await seedMixed();
    await signIn(page);
    await openAlbum(page, ids.mixed, 'Coast photos');
    const dialog = page.getByRole('dialog');
    const requestDelete = async (thumbnail) => {
      await thumbnail.hover({ force: true });
      await tile(page, thumbnail).getByRole('button').last().click();
      await expect(dialog.getByRole('heading', { name: 'Delete asset?' })).toBeVisible();
    };
    await requestDelete(thumbnails(page, 'image').nth(1));
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(thumbnails(page, 'image')).toHaveCount(2);

    await requestDelete(thumbnails(page, 'image').nth(1));
    await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
    await expect(toast(page, 'Media deleted')).toBeVisible();
    await expect(thumbnails(page, 'image')).toHaveCount(1);
    expect(await listObjects(mediaPath(ids.mixed, 'image', ''))).toEqual([mediaPath(ids.mixed, 'image', 'one.png')]);
    expect(await listObjects(mediaPath(ids.mixed, 'video', ''))).toHaveLength(1);

    await page.route('**/us-central1/deleteMediaAsset', (route) => route.abort());
    await requestDelete(thumbnails(page, 'image').first());
    await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
    await expect(toast(page, 'Delete failed')).toBeVisible();
    await expect(thumbnails(page, 'image')).toHaveCount(1);
  });

  test('older albums that store plain links show them without a delete button', async ({ page }) => {
    await seedMixed();
    await writeDoc(`albums/${ids.empty}`, albumDoc('Empty shelf', { images: [objectUrl(mediaPath(ids.mixed, 'image', 'one.png'))], mediaCount: 1 }));
    await signIn(page);
    await openAlbum(page, ids.empty, 'Empty shelf');
    await expect(thumbnails(page, 'image')).toHaveCount(1);
    await thumbnails(page, 'image').first().hover({ force: true });
    await expect(page.locator('div').filter({ has: page.locator('> img[alt="Image 1"]') }).getByRole('button', { name: /delete/i })).toHaveCount(0);
  });

  test('renames a book album and changes its cover', async ({ page }) => {
    await writeDoc(`books/${ids.cover}`, bookDoc('Empty shelf'));
    await writeDoc(`albums/${ids.cover}`, albumDoc('Empty shelf'));
    await signIn(page);
    await openAlbum(page, ids.cover, 'Empty shelf');
    await page.getByRole('button', { name: 'Edit asset details' }).click();
    const dialog = page.getByRole('dialog', { name: 'Edit Assets' });
    await expect(dialog.getByLabel('Asset Name')).toHaveValue('Empty shelf');
    await dialog.getByLabel('Asset Name').fill('');
    await expect(dialog.getByRole('button', { name: 'Save Changes' })).toBeDisabled();
    await dialog.getByLabel('Asset Name').fill('Full shelf');
    await dialog.locator('input[type="file"]').setInputFiles(image('new-cover.png'));
    await expect(dialog.getByRole('img', { name: 'Cover preview' })).toBeVisible();
    await dialog.getByRole('button', { name: 'Save Changes' }).click();
    await expect(toast(page, 'Asset updated successfully.')).toBeVisible();
    await expect(page.getByRole('heading', { level: 1, name: 'Full shelf' })).toBeVisible();
    const saved = await readDoc(`albums/${ids.cover}`);
    expect(saved.name).toBe('Full shelf');
    expect(saved.coverImage).toContain('new-cover.png');
  });

  test('deletes the open album after confirming and returns to the list', async ({ page }) => {
    await signIn(page);
    await openAlbum(page, ids.empty, 'Empty shelf');
    await page.getByRole('button', { name: 'Delete assets' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await page.getByRole('button', { name: 'Delete assets' }).click();
    await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
    await expect(toast(page, 'Assets deleted')).toBeVisible();
    await expect(page).toHaveURL(/\/media$/);
    expect(await readDoc(`albums/${ids.empty}`)).toBeNull();
  });

  test('each role gets only the actions it is allowed', async ({ page }) => {
    const access = { ownerId: otherUid, accessType: 'shared', sharedWith: [uid] };
    const asCoAuthor = (canManageMedia) => ({ ownerId: otherUid, members: { [otherUid]: 'Owner', [uid]: 'Co-author' }, memberPermissions: { [uid]: { canManageMedia } } });
    await Promise.all([
      writeDoc(`albums/${ids.book}`, albumDoc('Own book', { type: 'book' })), writeDoc(`books/${ids.book}`, bookDoc('Own book')),
      writeDoc(`albums/${ids.shared}`, albumDoc('Shared album', { accessPermission: access })),
      writeDoc(`albums/${ids.coauthor}`, albumDoc('Co-author album', { accessPermission: access })), writeDoc(`books/${ids.coauthor}`, bookDoc('Co-author album', asCoAuthor(true))),
      writeDoc(`albums/${ids.reader}`, albumDoc('Reader album', { accessPermission: access })), writeDoc(`books/${ids.reader}`, bookDoc('Reader album', asCoAuthor(false))),
    ]);
    await signIn(page);
    const cases = [
      [ids.empty, 'Empty shelf', { upload: true, edit: true, remove: true }, null],
      [ids.book, 'Own book', { upload: true, edit: true, remove: false }, 'This album is linked to a book. Delete the book to remove this album.'],
      [ids.shared, 'Shared album', { upload: false, edit: false, remove: false }, 'Only the album owner can upload media to this asset.'],
      [ids.coauthor, 'Co-author album', { upload: true, edit: false, remove: false }, 'This album is linked to a book. Delete the book to remove this album.'],
      [ids.reader, 'Reader album', { upload: false, edit: false, remove: false }, 'You need owner access or co-author media permission to upload here.'],
    ];
    for (const [id, name, allowed, hint] of cases) {
      await openAlbum(page, id, name);
      await expect(page.getByRole('button', { name: 'Upload media' }).first(), name).toBeEnabled({ enabled: allowed.upload });
      await expect(page.getByRole('button', { name: 'Edit asset details' }), name).toBeEnabled({ enabled: allowed.edit });
      await expect(page.getByRole('button', { name: 'Delete assets' }), name).toBeEnabled({ enabled: allowed.remove });
      if (hint) await expect(page.getByText(hint)).toBeVisible();
    }
  });

  test('a missing or private album is reported and shows none of its content', async ({ page }) => {
    await writeDoc(`albums/${ids.shared}`, albumDoc('Private album', { accessPermission: { ownerId: otherUid, accessType: 'private', sharedWith: [] } }));
    await signIn(page);
    await page.goto('/media/album/does-not-exist');
    await expect(toast(page, 'Error')).toBeVisible();
    await page.goto(`/media/album/${ids.shared}`);
    await expect(page.getByText(/Failed to load album/).first()).toBeVisible();
    await expect(page.getByText('Private album')).toHaveCount(0);
  });

  test('shows the same albums from an enterprise workspace and fits a phone', async ({ page }) => {
    await signIn(page);
    await page.route(/\/api\/v1\/me(?:\?.*)?$/, (route) => route.fulfill({ json: {
      user: { id: 'smoke-user', status: 'ACTIVE', systemRole: 'USER' },
      accounts: [['smoke-personal', 'PERSONAL', 'Personal Workspace', 'PERSONAL_OWNER'], ['team-one', 'ENTERPRISE', 'Airabook Team', 'MEMBER']]
        .map(([id, type, name, role]) => ({ id, type, name, role, slug: id, accountStatus: 'ACTIVE', membershipStatus: 'ACTIVE' })),
    } }));
    await page.goto('/v2/enterprise-home?accountId=team-one');
    await page.getByRole('link', { name: 'Asset Registry' }).or(page.getByRole('button', { name: 'Asset Registry' })).first().click();
    await expect(listHeading(page)).toBeVisible();
    await expect(albumTitle(page, 'Coast photos')).toBeVisible();

    await page.setViewportSize({ width: 390, height: 844 });
    for (const path of ['/media', `/media/album/${ids.empty}`]) {
      await page.goto(path);
      await expect(page.getByRole('heading', { name: 'Empty shelf' })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), path).toBeLessThanOrEqual(0);
    }
  });
});
