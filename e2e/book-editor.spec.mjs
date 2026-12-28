import { test, expect } from '@playwright/test';
import { mockPersonalWorkspaceAccess } from './helpers/personal-workspace.mjs';
import { mockFirebaseCallable } from './helpers/mock-firebase-callable.mjs';
import { createAuthUser, deleteAuthUser, deleteDoc, listDocIds, readDoc, writeDoc } from './helpers/emulator-admin.mjs';

// Writing, saving and organizing pages in the book editor, with the real functions and rules on the Firebase emulators.
const owner = { uid: 'editor-owner', email: 'editor-owner@airabook.dev', password: 'BookEditor2026', name: 'Olive Owner' };
const helper = { uid: 'editor-helper', email: 'editor-helper@airabook.dev', password: 'BookEditor2026', name: 'Hana Helper' };

test.describe('Book editor', () => {
  test.skip(process.env.PLAYWRIGHT_USE_EMULATOR !== 'true', 'Needs the Firebase emulators.');
  test.setTimeout(90_000);

  let bookId;
  test.beforeAll(async () => {
    for (const person of [owner, helper]) {
      await deleteAuthUser(person.uid).catch(() => {});
      await createAuthUser(person);
    }
  });
  test.afterAll(async () => {
    for (const { uid } of [owner, helper]) {
      await deleteAuthUser(uid);
      await deleteDoc(`users/${uid}`);
    }
  });
  test.beforeEach(({}, info) => { bookId = `editor-${info.line}-${Date.now()}`; });
  test.afterEach(async () => {
    for (const chapterId of await listDocIds(`books/${bookId}/chapters`)) {
      for (const pageId of await listDocIds(`books/${bookId}/chapters/${chapterId}/pages`)) {
        await deleteDoc(`books/${bookId}/chapters/${chapterId}/pages/${pageId}`);
      }
      await deleteDoc(`books/${bookId}/chapters/${chapterId}`);
    }
    const people = Object.keys((await readDoc(`books/${bookId}`))?.members || {});
    await deleteDoc(`books/${bookId}`);
    // The server takes the book off its people's accounts a moment later. Wait, so it can't undo the next test's book list.
    for (const uid of people) {
      await expect.poll(async () => ((await readDoc(`users/${uid}`))?.accessibleBookIds || []).map((book) => book.bookId), { timeout: 30_000 })
        .not.toContain(bookId);
    }
  });

  const pagePath = (chapterId, pageId) => `books/${bookId}/chapters/${chapterId}/pages/${pageId}`;
  const note = async (chapterId, pageId) => (await readDoc(pagePath(chapterId, pageId)))?.note || '';
  const seedBook = async (book = {}, pageExtra = {}) => {
    for (const person of [owner, helper]) {
      await writeDoc(`users/${person.uid}`, {
        uid: person.uid, email: person.email, displayName: person.name, accessibleAlbums: [],
        accessibleBookIds: [{ bookId, title: 'Tides', isOwner: person === owner, ownerId: owner.uid, coverImage: null }],
        billing: { planTier: 'creator', planLabel: 'Creator', creditBalance: 150 }, quotaCounters: { storageBytesUsed: 0, pages: 0 },
      });
    }
    await writeDoc(`books/${bookId}`, {
      title: 'Tides', babyName: 'Tides', ownerId: owner.uid, members: { [owner.uid]: 'Owner' }, isPublic: false, layoutMode: 'standard', ...book,
    });
    for (const [chapterId, title, order, pages] of [['c1', 'The Moon', 'a', [['p1', 'Gravity'], ['p2', 'Bulges']]], ['c2', 'The Sun', 'b', [['p3', 'Spring']]]]) {
      await writeDoc(`books/${bookId}/chapters/${chapterId}`, {
        title, order, pagesSummary: pages.map(([pageId, pageName], i) => ({ pageId, pageName, shortNote: pageName, order: 'gt'[i] })),
      });
      for (const [i, [pageId, pageName]] of pages.entries()) {
        await writeDoc(pagePath(chapterId, pageId), { chapterId, pageName, shortNote: pageName, order: 'gt'[i], note: `<p>${pageName} text.</p>`, media: [], ...pageExtra });
      }
    }
  };
  const signIn = async (page, person = owner) => {
    await mockPersonalWorkspaceAccess(page);
    await page.goto('/login', { waitUntil: 'domcontentloaded' });
    await page.locator('input[name="email"]').fill(person.email);
    await page.locator('input[name="password"]').fill(person.password);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await page.waitForURL('**/dashboard');
  };
  const open = async (page, { chapter = 'c1', pageId = 'p1', person, suffix = '' } = {}) => {
    await signIn(page, person);
    await page.goto(`/book/${bookId}${suffix}?chapter=${chapter}${pageId ? `&page=${pageId}` : ''}`);
    if (pageId) await expect(entry(page, pageId)).toBeVisible();
  };
  const entry = (page, pageId) => page.locator(`[data-page-id="${pageId}"]`);
  const text = (page, pageId) => entry(page, pageId).locator('.bn-editor');
  const status = (page, pageId) => entry(page, pageId).getByTestId('writing-save-status');
  const chapterRow = (page, title) => page.locator('.chapter-sidebar-row').filter({ hasText: title });
  const pageRow = (page, title) => page.locator('.chapter-page-row').filter({ hasText: title });
  const toast = (page, title) => page.getByText(title, { exact: true }).first();
  const saveButton = (page, pageId) => entry(page, pageId).locator('.editor-save-btn').last();
  // The editor keeps an empty line under the text, so the first line is the one with words.
  const typeAfterText = async (page, editor, words) => {
    await editor.locator('.bn-inline-content').first().click();
    await page.keyboard.press('End');
    await page.keyboard.type(words);
  };
  const write = async (page, pageId, words) => {
    await typeAfterText(page, text(page, pageId), words);
    await expect(status(page, pageId)).toContainText('Unsaved');
  };
  const holdCalls = async (page, name) => {
    let release;
    const gate = new Promise((resolve) => { release = resolve; });
    let calls = 0;
    await page.route(`**/${name}`, async (route) => {
      if (route.request().method() === 'POST') { calls += 1; await gate; }
      await route.continue();
    });
    return { release, count: () => calls };
  };

  test('unsaved text is saved before changing page, changing chapter, previewing and leaving the book', async ({ page }) => {
    await seedBook();
    await open(page);
    await write(page, 'p1', ' One.');
    await pageRow(page, 'Bulges').click();
    await expect.poll(() => new URL(page.url()).searchParams.get('page')).toBe('p2');
    expect(await note('c1', 'p1')).toContain('Gravity text. One.');

    await write(page, 'p2', ' Two.');
    await chapterRow(page, 'The Sun').click();
    await expect.poll(() => new URL(page.url()).searchParams.get('chapter')).toBe('c2');
    expect(await note('c1', 'p2')).toContain('Bulges text. Two.');

    await pageRow(page, 'Spring').click();
    await write(page, 'p3', ' Three.');
    await page.getByRole('button', { name: 'Preview', exact: true }).click();
    await page.waitForURL(`**/book/${bookId}/view`);
    expect(await note('c2', 'p3')).toContain('Spring text. Three.');

    await page.goto(`/book/${bookId}?chapter=c1&page=p1`);
    await write(page, 'p1', ' Four.');
    await page.getByRole('button', { name: /^(Back to books|Your books)$/ }).click();
    await page.waitForURL('**/books');
    expect(await note('c1', 'p1')).toContain('Gravity text. One. Four.');
  });

  test('a failed save keeps the text and the page, and saving again works', async ({ page }) => {
    await seedBook();
    await open(page);
    let failing = true;
    await page.route('**/updatePage', (route) => (failing && route.request().method() === 'POST' ? route.abort() : route.continue()));
    await write(page, 'p1', ' Keep me.');
    await saveButton(page, 'p1').click();
    await expect(toast(page, 'Save Failed')).toBeVisible();
    await expect(status(page, 'p1')).toContainText('Unsaved');
    await chapterRow(page, 'The Sun').click();
    await expect(toast(page, 'Changes could not be saved')).toBeVisible();
    await expect(text(page, 'p1')).toHaveText('Gravity text. Keep me.');
    expect(new URL(page.url()).searchParams.get('chapter')).toBe('c1');

    failing = false;
    await saveButton(page, 'p1').click();
    await expect(status(page, 'p1')).toContainText('Saved');
    expect(await note('c1', 'p1')).toContain('Gravity text. Keep me.');
  });

  test('text typed while a page is being saved stays, for a saved page and for a new one', async ({ page }) => {
    await seedBook();
    await open(page);
    const update = await holdCalls(page, 'updatePage');
    await write(page, 'p1', ' Before.');
    await saveButton(page, 'p1').click();
    await expect.poll(update.count).toBe(1);
    await typeAfterText(page, text(page, 'p1'), ' During.');
    update.release();
    await expect(toast(page, 'Page saved.')).toBeVisible();
    await expect(status(page, 'p1')).toContainText('Unsaved');
    await expect(text(page, 'p1')).toHaveText('Gravity text. Before. During.');
    await saveButton(page, 'p1').click();
    await expect(status(page, 'p1')).toContainText('Saved');
    expect(await note('c1', 'p1')).toContain('Before. During.');

    await chapterRow(page, 'The Moon').click();
    await page.getByTestId('add-page-btn').click();
    const draft = page.locator('[data-page-id^="temp_"]');
    await expect(draft).toHaveCount(1);
    const create = await holdCalls(page, 'createPage');
    await typeAfterText(page, draft, 'New page.');
    await draft.locator('.editor-save-btn').last().click();
    await expect.poll(create.count).toBe(1);
    await typeAfterText(page, draft, ' Added late.');
    create.release();
    await expect(draft).toHaveCount(0);
    const [created] = (await listDocIds(`books/${bookId}/chapters/c1/pages`)).filter((id) => !['p1', 'p2'].includes(id));
    await expect(text(page, created)).toHaveText('New page. Added late.');
    await expect(status(page, created)).toContainText('Unsaved');
    await saveButton(page, created).click();
    await expect(status(page, created)).toContainText('Saved');
    expect(await note('c1', created)).toContain('New page. Added late.');
    expect(await listDocIds(`books/${bookId}/chapters/c1/pages`)).toHaveLength(3);
    await expect(page.locator('.chapter-page-row')).toHaveCount(3);
  });

  test('a change from another session waits while this page has unsaved text', async ({ page }) => {
    await seedBook();
    await open(page);
    await write(page, 'p1', ' Mine.');
    const before = await readDoc(pagePath('c1', 'p1'));
    await writeDoc(pagePath('c1', 'p1'), { ...before, note: '<p>Someone else.</p>' });
    await writeDoc(pagePath('c1', 'p2'), { ...await readDoc(pagePath('c1', 'p2')), note: '<p>Changed elsewhere.</p>' });
    await expect(text(page, 'p2')).toHaveText('Changed elsewhere.');
    await expect(text(page, 'p1')).toHaveText('Gravity text. Mine.');
    await expect(status(page, 'p1')).toContainText('Unsaved');
    await saveButton(page, 'p1').click();
    await expect(status(page, 'p1')).toContainText('Saved');
    expect(await note('c1', 'p1')).toContain('Gravity text. Mine.');
  });

  test('pages move within a chapter and to another one without losing a fresh edit', async ({ page }) => {
    await seedBook();
    await open(page);
    const dragBelow = async (from, to) => {
      const start = await from.boundingBox();
      const end = await to.boundingBox();
      await page.mouse.move(start.x + 60, start.y + start.height / 2);
      await page.mouse.down();
      await page.mouse.move(start.x + 60, start.y + start.height / 2 + 12, { steps: 4 });
      await page.mouse.move(end.x + 60, end.y + end.height + 16, { steps: 12 });
      await page.waitForTimeout(250);
      await page.mouse.up();
    };
    const order = async (chapterId) => (await readDoc(`books/${bookId}/chapters/${chapterId}`)).pagesSummary.map((item) => item.pageId);
    await write(page, 'p1', ' Edited.');
    await dragBelow(pageRow(page, 'Gravity'), pageRow(page, 'Bulges'));
    await expect.poll(() => order('c1')).toEqual(['p2', 'p1']);
    await expect(page.locator('.chapter-page-row').first()).toContainText('Bulges');
    await expect(text(page, 'p1')).toHaveText('Gravity text. Edited.');
    await saveButton(page, 'p1').click();
    await expect.poll(() => note('c1', 'p1')).toContain('Gravity text. Edited.');

    // Open the other chapter's list without leaving this one, then move the page there.
    await chapterRow(page, 'The Sun').locator('button:has(path[d="m9 18 6-6-6-6"])').click();
    await expect(pageRow(page, 'Spring')).toBeVisible();
    await dragBelow(pageRow(page, 'Gravity'), pageRow(page, 'Spring'));
    await expect.poll(() => order('c2')).toEqual(['p3', 'p1']);
    expect(await order('c1')).toEqual(['p2']);
    expect(await note('c2', 'p1')).toContain('Gravity text. Edited.');
    expect(await readDoc(pagePath('c1', 'p1'))).toBeNull();
  });

  test('chapters and pages can be renamed, added after another page and deleted', async ({ page }) => {
    await seedBook();
    await open(page);
    await chapterRow(page, 'The Moon').getByText('The Moon').dblclick();
    const titleInput = page.locator('.chapter-sidebar-row input');
    await titleInput.fill('Lunar pull');
    await titleInput.press('Enter');
    await expect(toast(page, 'Chapter updated')).toBeVisible();
    expect((await readDoc(`books/${bookId}/chapters/c1`)).title).toBe('Lunar pull');

    // Leaving a changed title asks first.
    await chapterRow(page, 'The Sun').click();
    await expect(page.getByRole('heading', { name: 'The Sun', exact: true })).toBeVisible();
    await chapterRow(page, 'The Sun').getByText('The Sun').dblclick();
    await titleInput.fill('Something else');
    await page.getByRole('heading', { name: 'The Sun', exact: true }).click();
    const ask = page.getByRole('dialog', { name: 'Save changes?' });
    await ask.getByRole('button', { name: 'Discard' }).click();
    await expect(chapterRow(page, 'The Sun')).toBeVisible();
    expect((await readDoc(`books/${bookId}/chapters/c2`)).title).toBe('The Sun');

    await page.goto(`/book/${bookId}?chapter=c1&page=p1`);
    await pageRow(page, 'Bulges').getByText('Bulges').dblclick();
    await page.getByPlaceholder('Page name').fill('Two high tides');
    await page.getByPlaceholder('Page name').press('Enter');
    await expect(toast(page, 'Page name updated')).toBeVisible();
    expect((await readDoc(pagePath('c1', 'p2'))).pageName).toBe('Two high tides');

    await pageRow(page, 'Gravity').hover();
    await pageRow(page, 'Gravity').getByRole('button', { name: 'Page options' }).click();
    await page.getByRole('button', { name: 'Add page below', exact: true }).click();
    await expect(page.locator('[data-page-id]').nth(1)).toHaveAttribute('data-page-id', /^temp_/);
    await expect(page.locator('[data-page-id]')).toHaveCount(3);
    await page.locator('[data-page-id^="temp_"]').getByRole('button', { name: 'More page options' }).click();
    await page.getByRole('menuitem', { name: 'Delete page' }).click();
    await page.getByRole('button', { name: 'Confirm', exact: true }).click();
    await expect(page.locator('[data-page-id]')).toHaveCount(2);

    await entry(page, 'p2').getByRole('button', { name: 'More page options' }).click();
    await page.getByRole('menuitem', { name: 'Delete page' }).click();
    await page.getByRole('button', { name: 'Confirm', exact: true }).click();
    await expect(toast(page, 'Page has been deleted')).toBeVisible();
    await expect.poll(() => readDoc(pagePath('c1', 'p2'))).toBeNull();
    expect((await readDoc(`books/${bookId}/chapters/c1`)).pagesSummary.map((item) => item.pageId)).toEqual(['p1']);
  });

  test('a rewrite can be inserted or replace the page, and undone', async ({ page }) => {
    await seedBook();
    await mockFirebaseCallable(page, 'rewriteNote', async () => ({ data: { rewritten: 'Rewritten words.' } }));
    await open(page);
    const rewrite = async (action) => {
      await text(page, 'p1').locator('.bn-inline-content').first().click();
      await entry(page, 'p1').getByRole('button', { name: 'More page options' }).click();
      await page.getByRole('menuitem', { name: 'Rewrite page', exact: true }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Rewrite', exact: true }).click();
      const suggestion = page.getByRole('dialog').filter({ hasText: 'Rewritten words.' });
      await suggestion.getByRole('button', { name: action }).click();
      await expect(suggestion).toHaveCount(0);
    };
    await rewrite(/^Discard|Dismiss$/);
    await expect(text(page, 'p1')).toHaveText('Gravity text.');
    await rewrite(/^Insert/);
    await expect(text(page, 'p1')).toContainText('Gravity text.');
    await expect(text(page, 'p1')).toContainText('Rewritten words.');
    await text(page, 'p1').locator('.bn-inline-content').first().click();
    await page.keyboard.press('ControlOrMeta+z');
    await expect(text(page, 'p1')).not.toContainText('Rewritten words.');
    await expect(text(page, 'p1')).toContainText('Gravity text.');
    await rewrite(/^Replace/);
    await expect(text(page, 'p1')).toHaveText('Rewritten words.');
    await text(page, 'p1').locator('.bn-inline-content').first().click();
    await page.keyboard.press('ControlOrMeta+z');
    await expect(text(page, 'p1')).toContainText('Gravity text.');
  });

  test('a co-author can write but not delete chapters, publish or edit the book details', async ({ page }) => {
    await seedBook({ members: { [owner.uid]: 'Owner', [helper.uid]: 'Co-author' }, memberPermissions: { [helper.uid]: { canManageMedia: false } } });
    await open(page, { person: helper });
    await expect(page.getByRole('button', { name: 'Edit book details' })).toHaveCount(0);
    await expect(page.getByTestId('book-publish-button')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Co-authors$/i })).toHaveCount(0);
    await entry(page, 'p1').getByRole('button', { name: 'More page options' }).click();
    await expect(page.getByRole('menuitem', { name: 'Rewrite page' })).toBeVisible();
    await expect(page.getByTestId('book-detail-create-video')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('menu')).toHaveCount(0);
    await write(page, 'p1', ' From a helper.');
    await saveButton(page, 'p1').click();
    await expect(status(page, 'p1')).toContainText('Saved');
    expect(await note('c1', 'p1')).toContain('From a helper.');
  });

  test('the owner finds a person, invites them and cannot invite them twice', async ({ page }) => {
    await seedBook();
    await open(page);
    await page.getByRole('button', { name: /^Co-authors$/i }).click();
    const dialog = page.getByRole('dialog', { name: /Manage co-authors/i });
    await expect(dialog.getByText('No co-authors yet. Search for users above to invite them.')).toBeVisible();
    await dialog.getByLabel('Can manage media').check();
    await dialog.getByPlaceholder('Search by username or email...').fill('editor-helper');
    await dialog.getByRole('button', { name: 'Invite', exact: true }).click();
    await expect(toast(page, 'Invitation Sent')).toBeVisible();
    await expect(dialog.getByPlaceholder('Search by username or email...')).toHaveValue('');

    // Once they have joined, the same search shows their role instead of an invitation.
    await writeDoc(`books/${bookId}`, { ...await readDoc(`books/${bookId}`), members: { [owner.uid]: 'Owner', [helper.uid]: 'Co-author' } });
    await dialog.getByRole('button', { name: 'Close', exact: true }).last().click();
    await page.getByRole('button', { name: /^Co-authors$/i }).click();
    await dialog.getByPlaceholder('Search by username or email...').fill('editor-helper');
    await expect(dialog.getByText('Already co-author')).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Co-author', exact: true })).toBeDisabled();
  });

  test('the read-only view shows the pages without any way to change them', async ({ page }) => {
    await seedBook();
    await open(page, { suffix: '/view' });
    await expect(text(page, 'p1')).toHaveText('Gravity text.');
    await expect(text(page, 'p1')).toHaveAttribute('contenteditable', 'false');
    await expect(page.locator('.editor-save-btn')).toHaveCount(0);
    await expect(page.getByPlaceholder('New chapter...')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Open writing assistant' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Edit book details' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Edit', exact: true }).click();
    await page.waitForURL(`**/book/${bookId}`);
    await expect(page.getByPlaceholder('New chapter...')).toBeVisible();
  });

  test('the slash menu opens the media picker and the image prompt', async ({ page }) => {
    await seedBook();
    await open(page);
    await text(page, 'p1').locator('.bn-inline-content').last().click();
    await page.keyboard.press('End');
    await page.keyboard.press('Enter');
    await page.keyboard.type('/');
    const menu = page.locator('#bn-suggestion-menu');
    await expect(menu.getByText('Generate Image')).toBeVisible();
    await expect(menu.getByText('Heading 1', { exact: true })).toHaveCount(1);
    await menu.getByRole('button', { name: /^Media/ }).click();
    const picker = page.getByRole('dialog', { name: 'Add Media' });
    await expect(picker.getByRole('button', { name: 'Choose files' })).toBeVisible();
    await expect(picker.getByRole('button', { name: 'Attach file' })).toBeVisible();
    await picker.getByRole('button', { name: 'Choose from asset registry' }).click();
    await expect(picker.getByText(/No asset albums yet/)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(picker).toHaveCount(0);

    await text(page, 'p1').locator('.bn-inline-content').last().click();
    await page.keyboard.type('/genimg');
    await menu.getByRole('button', { name: /^Generate Image/ }).click();
    const prompt = page.getByRole('dialog', { name: 'Generate image' });
    await expect(prompt.getByPlaceholder('Describe the image you want to generate')).toBeFocused();
    await prompt.getByRole('button', { name: 'Generate', exact: true }).click();
    await expect(toast(page, 'Add a prompt')).toBeVisible();
    await prompt.getByRole('button', { name: 'Cancel' }).click();
    await expect(prompt).toHaveCount(0);
  });

  for (const [layoutMode, width, height] of [['a4', 794, 1123], ['scrapbook', 960, 960]]) {
    test(`${layoutMode} pages keep their paper size, tools and text`, async ({ page }) => {
      await page.setViewportSize({ width: 1600, height: 1000 });
      await seedBook({ layoutMode });
      await open(page);
      const sheet = entry(page, 'p1').locator('.page-sheet');
      await expect.poll(async () => sheet.evaluate((element) => [element.offsetWidth, element.offsetHeight])).toEqual([width, height]);
      await typeAfterText(page, text(page, 'p1'), ' On paper.');
      await entry(page, 'p1').getByPlaceholder('Prompt for rewrite or clip...').fill('Make it concise');
      await expect(entry(page, 'p1').getByRole('button', { name: 'Rewrite', exact: true })).toBeEnabled();
      await expect(entry(page, 'p1').getByTestId('book-detail-create-video')).toBeVisible();
      await saveButton(page, 'p1').click();
      await expect.poll(() => note('c1', 'p1')).toContain('Gravity text. On paper.');
    });
  }

  test('a baby journal page keeps its fields, limits and saving', async ({ page }) => {
    await seedBook({ templateType: 'babyJournalPage' }, { type: 'babyJournalPage', templateVersion: 1, content: { title: 'First smile', dadNotes: 'Dad was there.', momNotes: '' } });
    await open(page);
    await expect(entry(page, 'p1')).toContainText('Dad was there.');
    await expect(pageRow(page, 'First smile').first()).toBeVisible();
    const save = entry(page, 'p1').locator('.template-save-pill').getByRole('button', { name: 'Save', exact: true });
    await save.click();
    await expect(toast(page, 'Page saved.')).toBeVisible();
    expect((await readDoc(pagePath('c1', 'p1'))).content).toMatchObject({ title: 'First smile', dadNotes: 'Dad was there.' });
    await entry(page, 'p1').getByRole('button', { name: 'Next page' }).click();
    await expect(entry(page, 'p2')).toBeInViewport();
  });

  const picture = { name: 'shore.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64') };
  const pictureUrl = `data:image/png;base64,${picture.buffer.toString('base64')}`;
  const seedAlbum = async () => {
    const album = { id: `album-${bookId}`, name: 'Coast photos', mediaCount: 2 };
    await writeDoc(`albums/${album.id}`, {
      name: album.name, ownerId: owner.uid, accessPermission: { ownerId: owner.uid, accessType: 'private', sharedWith: [] },
      images: ['Wave', 'Cliff'].map((name) => ({ name, url: `${pictureUrl}#${name}`, storagePath: `${owner.uid}/${album.id}/${name}.png` })), videos: [],
    });
    // Every book has an album of its own; uploads read it to find the owner.
    await writeDoc(`albums/${bookId}`, { name: 'Tides', accessPermission: { ownerId: owner.uid, accessType: 'private', sharedWith: [] }, images: [], videos: [] });
    await writeDoc(`users/${owner.uid}`, { ...await readDoc(`users/${owner.uid}`), accessibleAlbums: [album] });
    return album;
  };
  const openSlashItem = async (page, item) => {
    await text(page, 'p1').locator('.bn-inline-content').last().click();
    await page.keyboard.type(`/${item}`);
    await page.locator('#bn-suggestion-menu').getByRole('button', { name: new RegExp(`^${item}`, 'i') }).first().click();
  };

  test('pictures are uploaded, taken from an album, viewed and removed', async ({ page }) => {
    await seedBook({}, { media: ['Old boat', 'Old pier'].map((name) => ({ name, type: 'image', url: `${pictureUrl}#${name}`, storagePath: `old/${name}.png` })) });
    const album = await seedAlbum();
    await open(page);
    const attached = async () => ((await readDoc(pagePath('c1', 'p1'))).embeddedMedia || []).map(({ name, source, albumId }) => ({ name, source, albumId }));

    await openSlashItem(page, 'media');
    const picker = page.getByRole('dialog', { name: 'Add Media' });
    const chooser = page.waitForEvent('filechooser');
    await picker.getByRole('button', { name: 'Choose files' }).click();
    await (await chooser).setFiles(picture);
    await expect(toast(page, 'Upload Success')).toBeVisible();
    await expect.poll(attached).toEqual([{ name: 'shore.png', source: 'pageMedia', albumId: bookId }]);

    await openSlashItem(page, 'media');
    await picker.getByRole('button', { name: 'Choose from asset registry' }).click();
    await picker.getByRole('button', { name: 'Wave' }).click();
    await picker.getByRole('button', { name: 'Cliff' }).click();
    await picker.getByRole('button', { name: 'Clear Selection' }).click();
    await picker.getByRole('button', { name: 'Wave' }).click();
    await picker.getByRole('button', { name: 'Add (1)' }).click();
    await expect(toast(page, 'Assets added')).toBeVisible();
    await expect(picker).toHaveCount(0);
    await expect.poll(attached).toContainEqual({ name: 'Wave', source: 'pageMedia', albumId: album.id });

    await openSlashItem(page, 'image');
    const inline = page.getByRole('dialog', { name: 'Insert Media' });
    await inline.getByRole('button', { name: 'Choose from asset registry' }).click();
    await inline.getByRole('button', { name: 'Cliff' }).click();
    await inline.getByRole('button', { name: 'Add (1)' }).click();
    await expect(text(page, 'p1').locator('img[src*="#Cliff"]')).toBeVisible();
    await saveButton(page, 'p1').click();
    await expect.poll(() => note('c1', 'p1')).toContain('#Cliff');

    const old = entry(page, 'p1').locator('.group.aspect-square');
    await expect(old).toHaveCount(2);
    await old.first().click();
    await expect(page.getByText('1 / 2', { exact: true })).toBeVisible();
    await page.keyboard.press('ArrowRight');
    await expect(page.getByText('2 / 2', { exact: true })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByText('2 / 2', { exact: true })).toHaveCount(0);
    await old.first().hover();
    await old.first().getByRole('button').click();
    await page.getByRole('button', { name: 'Confirm', exact: true }).click();
    await expect(old).toHaveCount(1);
    await expect.poll(async () => (await readDoc(pagePath('c1', 'p1'))).media.map(({ name }) => name)).toEqual(['Old pier']);
    await deleteDoc(`albums/${album.id}`);
    await deleteDoc(`albums/${bookId}`);
  });

  test('a picture can be made from a description', async ({ page }) => {
    await seedBook();
    let asked;
    await mockFirebaseCallable(page, 'generateImage', (route) => {
      asked = route.request().postDataJSON().data;
      return { result: { url: `${pictureUrl}#made`, storagePath: 'made/moon.png', name: 'Moon', albumId: bookId } };
    });
    await open(page);
    await openSlashItem(page, 'Generate Image');
    const prompt = page.getByRole('dialog', { name: 'Generate image' });
    await prompt.getByPlaceholder('Describe the image you want to generate').fill('The Moon over the sea');
    await prompt.getByRole('button', { name: 'Generate', exact: true }).click();
    await expect(toast(page, 'Image generated')).toBeVisible();
    await expect(text(page, 'p1').locator('img[src*="#made"]')).toBeVisible();
    expect(asked).toMatchObject({ prompt: 'The Moon over the sea', useContext: true, bookId, chapterId: 'c1', pageId: 'p1' });
    expect(asked.pageContext).toContain('Gravity text.');
  });

  test('a baby journal reflection is rewritten and its pictures are added and removed', async ({ page }) => {
    await seedBook({ templateType: 'babyJournalPage' }, { type: 'babyJournalPage', templateVersion: 1, content: { title: 'First smile', dadNotes: 'Dad was there.', momNotes: '' } });
    const album = await seedAlbum();
    await open(page);
    const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' };
    const calls = [];
    await page.route('**/*-page-block*', async (route) => {
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
      const body = route.request().postDataJSON();
      calls.push([body.action, body.section[0], body.pageText]);
      return route.fulfill({ headers: cors, json: { status: true, data: { blocks: [{ section: 'dadNotes', blockId: 'legacy-dadNotes', rewrittenText: 'Dad saw it first.' }] } } });
    });
    const journal = entry(page, 'p1');
    await journal.getByRole('button', { name: 'Rewrite', exact: true }).first().click();
    const suggestion = page.getByRole('dialog', { name: 'Reflection Rewrite Suggestion' });
    await expect(suggestion).toContainText('Dad saw it first.');
    await suggestion.getByRole('button', { name: 'Discard' }).click();
    await expect(toast(page, 'Rewrite discarded')).toBeVisible();
    await journal.getByRole('button', { name: 'Rewrite', exact: true }).first().click();
    await suggestion.getByRole('button', { name: 'Replace' }).click();
    await expect(suggestion).toHaveCount(0);
    await expect(journal).toContainText('Dad saw it first.');
    expect(calls.at(-1)).toEqual(['replace', 'dadNotes', 'Dad saw it first.']);

    await journal.getByRole('button', { name: 'Add photos or videos' }).click();
    const picker = page.getByRole('dialog', { name: 'Add Media' });
    await picker.getByRole('button', { name: 'Choose from asset registry' }).click();
    await picker.getByRole('button', { name: 'Wave' }).click();
    await picker.getByRole('button', { name: 'Add (1)' }).click();
    await expect(journal.locator('img[src*="#Wave"]').first()).toBeVisible();
    await journal.locator('.template-save-pill').getByRole('button', { name: 'Save', exact: true }).click();
    await expect.poll(async () => (await readDoc(pagePath('c1', 'p1'))).content.dadNotes).toContain('Dad saw it first.');
    await expect.poll(async () => ((await readDoc(pagePath('c1', 'p1'))).media || []).map(({ name }) => name)).toEqual(['Wave']);
    await deleteDoc(`albums/${album.id}`);
  });

  const seedJournal = async (content = {}, extra = {}, book = {}) => {
    await seedBook({ templateType: 'babyJournalPage', ...book });
    await writeDoc(pagePath('c1', 'p1'), {
      chapterId: 'c1', pageName: content.title || '', shortNote: content.title || '', order: 'g', note: '', type: 'babyJournalPage', templateVersion: 'v1',
      content: { title: '', date: '', dadNotes: '', momNotes: '', imageUrl: '', ...content }, media: [], ...extra,
    });
  };
  const writing = (page, who) => entry(page, 'p1').getByRole('textbox', { name: `${who}'s reflection` });
  const journalSave = (page) => entry(page, 'p1').locator('.template-save-pill').getByRole('button', { name: 'Save', exact: true });
  const photos = (count) => Array.from({ length: count }, (_, i) => ({ url: `${pictureUrl}#Photo${i + 1}`, storagePath: `media/photo${i + 1}.png`, name: `Photo ${i + 1}`, type: 'image' }));

  test('every part of a journal page is written, saved, still there after a reload, and published as plain text', async ({ page }) => {
    await seedJournal();
    await open(page);
    const journal = entry(page, 'p1');
    const title = journal.getByRole('textbox', { name: 'Page title' });
    await expect(title).toHaveAttribute('placeholder', 'Name this memory');
    await expect(journal.getByTestId('journal-save-status')).toHaveText('Saved');
    const longTitle = 'The morning you smiled back at both of us, twice, before anyone had even made the coffee';
    await title.fill(longTitle);
    await expect(journal.getByTestId('journal-save-status')).toHaveText('Unsaved');
    expect(await title.evaluate((field) => field.scrollHeight - field.clientHeight)).toBeLessThanOrEqual(1);
    await journal.getByLabel('Date', { exact: true }).fill('2026-10-04');
    await expect(journal).toContainText('October 4, 2026');
    await writing(page, 'Dad').click();
    await page.keyboard.type('You smiled & I <cried>. ');
    await journal.getByRole('button', { name: 'Bold' }).first().click();
    await page.keyboard.type('Twice.');
    await writing(page, 'Mom').click();
    await journal.getByRole('button', { name: 'Bulleted list' }).nth(1).click();
    await page.keyboard.type('I ran in.');
    await journalSave(page).click();
    await expect(toast(page, 'Page saved.')).toBeVisible();
    await expect(journal.getByTestId('journal-save-status')).toHaveText('Saved');

    const saved = await readDoc(pagePath('c1', 'p1'));
    expect(saved.content).toMatchObject({
      title: longTitle, date: '2026-10-04', momNotes: '<ul><li>I ran in.</li></ul>',
      dadNotes: '<p>You smiled &amp; I &lt;cried&gt;. <strong>Twice.</strong></p>',
    });
    expect(saved.pageName).toBe(longTitle);
    expect(saved.note).toBe(`<h2>${longTitle}</h2><p><strong>Dad:</strong></p><p>You smiled &amp; I &lt;cried&gt;. <strong>Twice.</strong></p><p><strong>Mom:</strong></p><ul><li>I ran in.</li></ul>`);

    await page.reload();
    await expect(title).toHaveValue(longTitle);
    await expect(journal.getByLabel('Date', { exact: true })).toHaveValue('2026-10-04');
    await expect(writing(page, 'Dad').locator('strong')).toHaveText('Twice.');
    await expect(writing(page, 'Mom').locator('li')).toHaveText('I ran in.');

    await page.getByTestId('book-publish-button').click();
    await page.getByTestId('publish-confirm').click();
    await expect(page.getByTestId('publish-dialog')).toBeHidden({ timeout: 20_000 });
    await page.goto(`/p/book_${bookId}`);
    const published = page.getByTestId('publication-reader').locator('.publication-page');
    await expect(published).toContainText('You smiled & I <cried>. Twice.');
    await expect(published.locator('li')).toHaveText('I ran in.');
    expect(await published.innerText()).not.toMatch(/<\/?(p|ul|li|strong)>/);
  });

  test('a journal page takes five photos and videos, shows when a reflection is too long, and keeps its tools within reach of the keyboard', async ({ page }) => {
    await seedJournal({ title: 'First smile', dadNotes: '<p>Dad was there.</p>' }, { media: photos(4) });
    const album = await seedAlbum();
    await open(page);
    const journal = entry(page, 'p1');
    await journal.getByRole('button', { name: 'Add 1 more' }).click();
    const picker = page.getByRole('dialog', { name: 'Add Media' });
    await picker.getByRole('button', { name: 'Choose from asset registry' }).click();
    await picker.getByRole('button', { name: 'Wave' }).click();
    await picker.getByRole('button', { name: 'Add (1)' }).click();
    await expect(journal.locator('.journal-media-item')).toHaveCount(5);
    await expect(journal.getByRole('button', { name: /^Add \d more$/ })).toHaveCount(0);
    await journal.getByRole('button', { name: 'Enlarge photo 2' }).click();
    await page.keyboard.press('Escape');
    const remove = journal.getByRole('button', { name: 'Remove photo 1' });
    await remove.focus();
    await expect(remove).toHaveCSS('opacity', '1');
    await remove.press('Enter');
    await expect(journal.getByRole('button', { name: 'Add 1 more' })).toBeVisible();
    await journalSave(page).click();
    await expect.poll(async () => (await readDoc(pagePath('c1', 'p1'))).media.map(({ name }) => name)).toEqual(['Photo 2', 'Photo 3', 'Photo 4', 'Wave']);

    const tools = journal.getByRole('group', { name: "Format Dad's reflection" });
    await tools.getByRole('button', { name: 'Bold' }).focus();
    await expect(tools).toHaveCSS('opacity', '1');
    for (const name of ['Italic', 'Underline', 'Numbered list', 'Bulleted list', 'Text color', 'Highlight', 'Clear formatting']) {
      await page.keyboard.press('Tab');
      await expect(tools.getByRole('button', { name, exact: true })).toBeFocused();
    }
    await journal.getByRole('button', { name: 'Rewrite options' }).first().click();
    for (const option of ['Improve clarity', 'Make it concise', 'Fix grammar', 'Expand this', 'Translate to Nepali']) {
      await journal.getByRole('button', { name: option, exact: true }).click();
      await expect(journal.getByRole('textbox', { name: 'Rewrite instruction' })).toHaveValue(option);
    }

    await writing(page, 'Dad').fill('a'.repeat(503));
    await writing(page, 'Mom').click();
    await expect(journal.getByText('Over by 3')).toBeVisible();
    await expect(journal.getByText('Character limit exceeded for Dad reflection.')).toBeVisible();
    await expect(journalSave(page)).toBeDisabled();
    await expect(journal.getByRole('button', { name: "Save Dad's reflection" })).toBeDisabled();
    await writing(page, 'Dad').fill('a'.repeat(500));
    await expect(journal.getByText('500 of 500')).toBeVisible();
    await expect(journalSave(page)).toBeEnabled();
    await deleteDoc(`albums/${album.id}`);
  });

  test('reading a journal page shows only what was filled in, safely, and an empty one offers to start writing', async ({ page }) => {
    await seedJournal({ title: 'First smile', dadNotes: '<p>Dad was <strong>there</strong>.</p><img src="x" onerror="window.__ran=1"><script>window.__ran=1</script>' }, { media: photos(3) });
    await writeDoc(pagePath('c1', 'p2'), { chapterId: 'c1', pageName: 'Untitled Page', shortNote: 'Untitled Page', order: 't', note: '', type: 'babyJournalPage', content: {}, media: [] });
    await open(page, { suffix: '/view' });
    const journal = entry(page, 'p1');
    await expect(journal.getByRole('heading', { name: 'First smile' })).toBeVisible();
    await expect(journal.locator('.journal-text strong')).toHaveText('there');
    await expect(journal.locator('.journal-text img')).toHaveCount(0);
    expect(await page.evaluate(() => window.__ran)).toBeUndefined();
    await expect(journal.getByRole('heading', { name: 'Mom' })).toHaveCount(0);
    await expect(journal.getByText(/of 500|Add a date|Add \d more|Tip:|What happened/)).toHaveCount(0);
    await expect(journal.locator('textarea, input:not([type="file"]), .ql-editor')).toHaveCount(0);
    const [first, second] = await Promise.all([0, 1].map((i) => journal.locator('.journal-media-item').nth(i).boundingBox()));
    expect(first.width / first.height).toBeCloseTo(16 / 9, 1);
    expect(second.width).toBeLessThan(first.width / 2.5);

    const empty = entry(page, 'p2');
    await expect(empty.getByText('This page is still empty')).toBeVisible();
    await empty.getByRole('button', { name: 'Start writing' }).click();
    await expect.poll(() => new URL(page.url()).pathname).toBe(`/book/${bookId}`);
    await expect(entry(page, 'p2').getByRole('textbox', { name: 'Page title' })).toBeVisible();
  });

  test('someone who may only read a book cannot change its journal page', async ({ page }) => {
    await seedJournal({ title: '', dadNotes: '' }, {}, { isPublic: true });
    await open(page, { person: helper });
    const journal = entry(page, 'p1');
    await expect(journal.getByText('This page is still empty')).toBeVisible();
    await expect(journal.getByRole('button')).toHaveText([/Bulges/]);
    await expect(journal.locator('textarea, .ql-editor')).toHaveCount(0);
  });

  test('on a phone a journal page fits, and its tools and Save are easy to reach', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await seedJournal({ title: 'First smile', dadNotes: '<p>Dad was there.</p>' }, { media: photos(2) });
    await open(page);
    const journal = entry(page, 'p1');
    const tools = journal.getByRole('group', { name: "Format Dad's reflection" });
    await expect(tools).toBeHidden();
    await expect(journal.getByRole('button', { name: 'Remove photo 1' })).toHaveCSS('opacity', '1');
    await writing(page, 'Dad').click();
    await tools.getByRole('button', { name: 'Italic' }).click();
    await page.keyboard.type(' Smiling.');
    await expect(writing(page, 'Dad').locator('em')).toHaveText('Smiling.');
    expect((await writing(page, 'Dad').boundingBox()).width).toBe(350);
    expect((await journalSave(page).boundingBox()).height).toBeGreaterThanOrEqual(40);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    await journalSave(page).click();
    await expect.poll(async () => (await readDoc(pagePath('c1', 'p1'))).content.dadNotes).toContain('<em>');
  });

  test('on a phone an A4 page keeps its paper size while its actions stay full size', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await seedBook({ layoutMode: 'a4' });
    await open(page);
    const sheet = entry(page, 'p1').locator('.page-sheet');
    await expect.poll(async () => sheet.evaluate((element) => [element.offsetWidth, element.offsetHeight])).toEqual([794, 1123]);
    await typeAfterText(page, text(page, 'p1'), ' On paper.');
    const save = saveButton(page, 'p1');
    await expect.poll(async () => (await save.boundingBox()).height).toBe(46);
    expect(await sheet.locator('.editor-action-bar').count()).toBe(0);
    await save.click();
    await expect.poll(() => note('c1', 'p1')).toContain('On paper.');
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  });

  test('the + on a chapter adds a page at its end, for the open chapter and for another one', async ({ page }) => {
    await seedBook();
    await writeDoc(`books/${bookId}/chapters/c2`, { ...await readDoc(`books/${bookId}/chapters/c2`), title: 'The Sun and every other long name a chapter can have' });
    await open(page);
    const pageIds = () => page.locator('[data-page-id]').evaluateAll((items) => items.map((item) => item.dataset.pageId.replace(/^temp_.*/, 'new')));
    const add = (title) => chapterRow(page, title).getByRole('button', { name: `New page in ${title}` });
    await expect(pageRow(page, 'Gravity').getByRole('button')).toHaveCount(1);
    await page.getByRole('heading', { name: 'Tides', exact: true }).hover();
    await expect(add('The Moon')).toHaveCSS('opacity', '0');
    const nameWidth = () => chapterRow(page, 'The Sun').locator('span.truncate').evaluate((name) => name.clientWidth);
    const before = await nameWidth();
    await chapterRow(page, 'The Sun').hover();
    const sun = 'The Sun and every other long name a chapter can have';
    await expect(add(sun)).toHaveCSS('opacity', '1');
    expect(await nameWidth()).toBe(before);

    await write(page, 'p1', ' Kept.');
    await add('The Moon').focus();
    await expect(add('The Moon')).toHaveCSS('opacity', '1');
    await add('The Moon').press('Enter');
    await expect.poll(pageIds).toEqual(['p1', 'p2', 'new']);
    expect(await note('c1', 'p1')).toContain('Kept.');
    const draft = page.locator('[data-page-id^="temp_"]');
    await expect(draft).toBeInViewport();
    await typeAfterText(page, draft, 'Third page.');

    // An unsaved page is saved before the other chapter opens.
    await add(sun).click();
    await expect.poll(pageIds).toEqual(['p3', 'new']);
    await expect.poll(async () => (await listDocIds(`books/${bookId}/chapters/c1/pages`)).length).toBe(3);
    await expect(page.locator('.chapter-page-row')).toHaveCount(2);
    await expect(page.locator('.chapter-page-row').last()).toHaveClass(/chapter-page-row-active/);
    await typeAfterText(page, draft, 'After spring.');
    await draft.locator('.editor-save-btn').last().click();
    await expect.poll(async () => (await listDocIds(`books/${bookId}/chapters/c2/pages`)).length).toBe(2);
    await page.reload();
    await expect(page.locator('.chapter-page-row')).toHaveCount(5);
    await pageRow(page, 'After spring.').click();
    await expect(page.locator('[data-page-id]').last().locator('.bn-editor')).toContainText('After spring.');
    await expect.poll(pageIds).toHaveLength(2);
  });

  test('the writing assistant is open when there is room, stays out of the way, and remembers being closed', async ({ page }) => {
    const requests = [];
    page.on('request', (request) => { if (/\/api\/v1\/|suggest|generate|rewrite|queryBook/i.test(request.url()) && request.method() === 'POST' && !/src\/|node_modules/.test(request.url())) requests.push(request.url()); });
    await page.setViewportSize({ width: 1440, height: 900 });
    await seedBook();
    await open(page);
    const assistant = page.getByRole('complementary', { name: 'Writing assistant' });
    const launcher = page.getByRole('button', { name: 'Open writing assistant' });
    await expect(assistant).toBeVisible();
    await expect(assistant.getByRole('textbox', { name: 'Message writing assistant' })).not.toBeFocused();
    // The buttons beside a paragraph are not cut off by the chapter list.
    await text(page, 'p1').hover();
    const chapterList = await page.getByRole('region', { name: 'Book contents' }).boundingBox();
    await expect.poll(async () => (await page.locator('.bn-side-menu').boundingBox())?.x).toBeGreaterThanOrEqual(chapterList.x + chapterList.width);
    await write(page, 'p1', ' Still mine.');
    await expect(text(page, 'p1')).toHaveText('Gravity text. Still mine.');
    expect(requests).toEqual([]);

    await page.setViewportSize({ width: 1280, height: 800 });
    await expect(assistant).toHaveCount(0);
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(assistant).toBeVisible();
    await saveButton(page, 'p1').click();
    await expect(status(page, 'p1')).toContainText('Saved');

    // Someone who is using it keeps it in a narrower window.
    await assistant.getByRole('textbox', { name: 'Message writing assistant' }).fill('A question');
    await assistant.getByRole('textbox', { name: 'Message writing assistant' }).press('End');
    await page.setViewportSize({ width: 1280, height: 800 });
    await expect(assistant.getByRole('textbox', { name: 'Message writing assistant' })).toHaveValue('A question');
    await assistant.getByRole('button', { name: 'Close writing assistant' }).click();
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(launcher).toBeVisible();
    await page.reload();
    await expect(entry(page, 'p1')).toBeVisible();
    await expect(launcher).toBeVisible();
    await launcher.click();
    await expect(assistant.getByRole('textbox', { name: 'Message writing assistant' })).toBeFocused();
    await page.reload();
    await expect(assistant).toBeVisible();
    await page.getByRole('button', { name: 'Preview' }).click();
    await page.waitForURL(`**/book/${bookId}/view**`);
    await expect(entry(page, 'p1')).toBeVisible();
    await expect(assistant).toHaveCount(0);
  });

  test('beside the assistant an A4 sheet keeps its full size', async ({ page }) => {
    await page.setViewportSize({ width: 1540, height: 900 });
    await seedBook({ layoutMode: 'a4' });
    await open(page);
    const assistant = page.getByRole('complementary', { name: 'Writing assistant' });
    await expect(assistant).toBeVisible();
    await expect.poll(async () => Math.round((await entry(page, 'p1').locator('.page-sheet').boundingBox()).width)).toBe(794);
    await page.setViewportSize({ width: 1500, height: 900 });
    await expect(assistant).toHaveCount(0);
  });

  test('the chapter list hides and comes back, and page links lead to the next and previous page', async ({ page }) => {
    await seedBook();
    await open(page);
    await page.getByRole('button', { name: 'Hide chapters' }).click();
    await expect(pageRow(page, 'Bulges')).toBeHidden();
    await expect(page.getByRole('button', { name: 'Your books', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Show chapters' }).click();
    await expect(pageRow(page, 'Bulges')).toBeVisible();

    await expect(entry(page, 'p1').getByRole('button', { name: /^Previous page/ })).toHaveCount(0);
    await entry(page, 'p1').getByRole('button', { name: 'Next page: Bulges' }).click();
    await expect(entry(page, 'p2').getByRole('textbox', { name: 'Page name' })).toBeInViewport();
    await expect(pageRow(page, 'Bulges')).toHaveClass(/chapter-page-row-active/);
    await entry(page, 'p2').getByRole('button', { name: 'Previous page: Gravity' }).click();
    await expect(entry(page, 'p1').getByRole('textbox', { name: 'Page name' })).toBeInViewport();
  });

  test('the app menu shrinks to icons in a book and goes back to the saved choice outside it', async ({ page }) => {
    await seedBook();
    await signIn(page);
    const menu = page.locator('aside.app-sidebar');
    const width = async () => Math.round((await menu.boundingBox()).width);
    await expect.poll(width).toBe(244);

    await page.goto(`/book/${bookId}?chapter=c1&page=p1`);
    await expect(entry(page, 'p1')).toBeVisible();
    await expect.poll(width).toBe(60);
    await expect(pageRow(page, 'Bulges')).toBeVisible();
    await expect(menu.getByTitle('Movies', { exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'Expand sidebar' }).click();
    await expect.poll(width).toBe(244);
    await pageRow(page, 'Bulges').click();
    await expect.poll(() => new URL(page.url()).searchParams.get('page')).toBe('p2');
    expect(await width()).toBe(244);
    await page.getByRole('button', { name: 'Preview' }).click();
    await page.waitForURL(`**/book/${bookId}/view**`);
    await expect(entry(page, 'p1')).toBeVisible();
    expect(await width()).toBe(244);
    await page.reload();
    await expect(entry(page, 'p1')).toBeVisible();
    expect(await width()).toBe(244);
    await page.getByRole('button', { name: 'Edit', exact: true }).click();
    await page.goto(`/book/${bookId}?chapter=c1&page=p2`);
    await page.getByRole('button', { name: 'Collapse sidebar' }).click();
    await expect.poll(width).toBe(60);
    expect(await page.evaluate(() => localStorage.getItem('sidebarCollapsed'))).toBeNull();

    await menu.getByTitle('Books', { exact: true }).click();
    await page.waitForURL('**/books');
    await expect.poll(width).toBe(244);
    await page.getByRole('button', { name: 'Collapse sidebar' }).click();
    await expect.poll(width).toBe(60);
    await page.goBack();
    await expect(entry(page, 'p2')).toBeVisible();
    await page.getByRole('button', { name: 'Expand sidebar' }).click();
    await expect.poll(width).toBe(244);
    await page.goForward();
    await expect.poll(width).toBe(60);
  });

  test('on a phone the chapters open over the page and close after choosing one', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await seedBook();
    await open(page);
    await expect(pageRow(page, 'Bulges')).toBeHidden();
    await expect(page.getByRole('button', { name: 'Open writing assistant' })).toBeVisible();
    await write(page, 'p1', ' From a phone.');
    await expect(saveButton(page, 'p1')).toBeInViewport();
    await page.getByRole('button', { name: 'Show chapters' }).click();
    await expect(chapterRow(page, 'The Sun').getByRole('button', { name: 'New page in The Sun' })).toHaveCSS('opacity', '1');
    await pageRow(page, 'Bulges').click();
    await expect(pageRow(page, 'Bulges')).toBeHidden();
    await expect.poll(() => new URL(page.url()).searchParams.get('page')).toBe('p2');
    expect(await note('c1', 'p1')).toContain('From a phone.');
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  });
});
