import { test, expect } from '@playwright/test';
import { knowledgeCollections, knowledgeFilesFixture, knowledgePreviewPdf } from './helpers/knowledge-files.mjs';

const personal = { id: 'personal', type: 'PERSONAL', name: 'My Personal Workspace', accountStatus: 'ACTIVE', membershipStatus: 'ACTIVE', role: 'PERSONAL_OWNER' };
const enterprise = { id: 'team-one', type: 'ENTERPRISE', name: 'Airabook Team', slug: 'team-one', accountStatus: 'ACTIVE', membershipStatus: 'ACTIVE', role: 'OWNER' };

test('knowledge base Spring edit saves from cards and details and survives refresh', async ({ page }) => {
  const state = await fixture(page, { signedIn: true, initialRoute: '/v2/enterprise-home/knowledge-base?accountId=team-one' });
  await page.getByLabel('Search collections').fill('HR');
  await page.getByRole('button', { name: 'Edit HR & company policies', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Edit collection', exact: true });
  await expect(dialog.getByLabel('Collection name')).toHaveValue('HR & company policies');
  await expect(dialog.getByLabel('Description')).not.toHaveValue('');
  await dialog.getByLabel('Collection name').fill('');
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await expect(dialog.getByRole('alert')).toHaveText('Enter a collection name.');
  await dialog.getByLabel('Collection name').fill('Product documentation');
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await expect(dialog.getByRole('alert')).toContainText('already exists');
  expect((state.knowledgeRequests || []).filter((item) => item.method === 'PATCH')).toHaveLength(0);
  await dialog.getByLabel('Collection name').fill('  People handbook  ');
  await dialog.getByLabel('Description').fill('  Updated team guidance.  ');
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByLabel('Search collections')).toHaveValue('');
  const card = page.getByRole('article', { name: 'People handbook', exact: true });
  await expect(card).toContainText('Updated team guidance.');
  await expect(card.getByRole('button', { name: 'Edit People handbook', exact: true })).toBeFocused();
  const request = state.knowledgeRequests.find((item) => item.method === 'PATCH');
  expect(new URL(request.url).pathname).toBe('/api/v1/accounts/team-one/knowledge-groups/sample-hr');
  expect(request.authorization).toBe('Bearer fixture-token');
  expect(JSON.parse(request.body)).toEqual({ name: 'People handbook', description: 'Updated team guidance.' });
  await card.getByRole('link').click();
  await expect(page).toHaveURL(/collectionId=sample-hr/);
  await expect(page.getByRole('table', { name: 'Collection documents' })).toContainText('Employee handbook.pdf');
  await page.getByRole('button', { name: 'Edit People handbook', exact: true }).click();
  await expect(dialog.getByLabel('Description')).toHaveValue('Updated team guidance.');
  await dialog.getByLabel('Description').fill('');
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText('No description provided.', { exact: true })).toBeVisible();
  const clearRequest = state.knowledgeRequests.filter((item) => item.method === 'PATCH').at(-1);
  expect(JSON.parse(clearRequest.body)).toEqual({ name: 'People handbook', description: null });
  await page.getByRole('link', { name: 'Dashboard', exact: true }).click();
  await page.getByRole('navigation', { name: 'Enterprise navigation' }).getByRole('link', { name: 'Knowledge Base', exact: true }).click();
  await expect(card).toContainText('No description provided.');
  expect(state.knowledgeRequests.filter((item) => item.method === 'GET')).toHaveLength(1);
  await card.getByRole('link').click();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'People handbook', exact: true })).toBeVisible();
  await expect(page.getByText('No description provided.', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Back to collections' }).click();
  await expect(card).toContainText('No description provided.');
  expect(state.crashes).toEqual([]);
});

test('knowledge base Spring edit preserves input on errors and blocks repeated saves', async ({ page }) => {
  const state = await fixture(page, { signedIn: true, initialRoute: '/v2/enterprise-home/knowledge-base?accountId=team-one' });
  await page.getByRole('button', { name: 'List view', exact: true }).click();
  await page.getByRole('button', { name: 'Edit Customer support', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Edit collection', exact: true });
  await dialog.getByLabel('Collection name').fill('Help center');
  for (const [status, message] of [[409, 'already exists'], [403, 'permission'], [404, 'no longer available'], [500, 'Please try again']]) {
    state.updateGroupStatus = status;
    await dialog.getByRole('button', { name: 'Save changes' }).click();
    await expect(dialog.getByRole('alert')).toContainText(message);
    await expect(dialog.getByLabel('Collection name')).toHaveValue('Help center');
    await expect(page.getByRole('article', { name: 'Help center', exact: true })).toHaveCount(0);
  }
  state.updateGroupStatus = 0;
  let release;
  state.updateGroupGate = new Promise((resolve) => { release = resolve; });
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await expect(dialog.getByRole('button', { name: 'Saving…', exact: true })).toBeDisabled();
  await expect(dialog.getByRole('button', { name: 'Cancel', exact: true })).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeVisible();
  release();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('article', { name: 'Help center', exact: true })).toBeVisible();
  expect(state.knowledgeRequests.filter((item) => item.method === 'PATCH')).toHaveLength(5);
  await page.getByRole('button', { name: 'Edit Help center', exact: true }).click();
  await dialog.getByLabel('Collection name').fill('Discard this change');
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(page.getByRole('article', { name: 'Help center', exact: true })).toBeVisible();
  expect(state.knowledgeRequests.filter((item) => item.method === 'PATCH')).toHaveLength(5);
  expect(state.crashes).toEqual([]);
});

for (const theme of ['light', 'dark', 'matrix']) {
  test(`knowledge base Spring edit fits mobile in ${theme} theme`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const state = await fixture(page, { signedIn: true, theme, initialRoute: '/v2/enterprise-home/knowledge-base?accountId=team-one&collectionId=sample-support' });
    await page.getByRole('button', { name: 'Edit Customer support', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Edit collection', exact: true });
    await dialog.getByLabel('Collection name').fill('Support guides');
    expect(await dialog.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
    await page.screenshot({ path: `/tmp/airabook-collection-edit-${theme}.png`, animations: 'disabled' });
    await dialog.getByRole('button', { name: 'Save changes' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Support guides', exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Support guides', exact: true })).toBeVisible();
    expect(state.crashes).toEqual([]);
  });
}

test('knowledge base Spring collections handle pagination, save failures and persistence', async ({ page }) => {
  const state = await fixture(page, { signedIn: true, initialRoute: '/v2/enterprise-home?accountId=team-one' });
  state.knowledgePageSize = 1;
  await page.getByRole('link', { name: 'Knowledge Base', exact: true }).click();
  await expect(page.getByRole('article')).toHaveCount(3);
  expect(state.knowledgeRequests.filter((item) => item.method === 'GET')).toHaveLength(3);
  expect(state.knowledgeRequests.every((item) => item.authorization === 'Bearer fixture-token')).toBe(true);
  await page.getByRole('button', { name: 'New collection', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Create collection', exact: true });
  await dialog.getByLabel('Collection name').fill(' Team standards ');
  await dialog.getByLabel('Description').fill(' Review guidance ');
  state.createGroupStatus = 409;
  await dialog.getByRole('button', { name: 'Create collection', exact: true }).click();
  await expect(dialog.getByRole('alert')).toContainText('already exists');
  await expect(dialog.getByLabel('Collection name')).toHaveValue(' Team standards ');
  state.createGroupStatus = 0;
  let release;
  state.createGroupGate = new Promise((resolve) => { release = resolve; });
  await dialog.getByRole('button', { name: 'Create collection', exact: true }).click();
  await expect(dialog.getByRole('button', { name: 'Saving…', exact: true })).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeVisible();
  release();
  await expect(dialog).toHaveCount(0);
  const created = page.getByRole('article', { name: 'Team standards', exact: true });
  await expect(created).toBeVisible();
  expect(JSON.parse(state.knowledgeRequests.filter((item) => item.method === 'POST').at(-1).body)).toEqual({ name: 'Team standards', description: 'Review guidance' });
  await expect(created.getByRole('button', { name: /Remove/ })).toHaveCount(0);
  await page.getByRole('link', { name: 'Dashboard', exact: true }).click();
  await page.getByRole('link', { name: 'Knowledge Base', exact: true }).click();
  await expect(created).toBeVisible();
  expect(state.knowledgeRequests.filter((item) => item.method === 'GET')).toHaveLength(3);
  await page.reload();
  await expect(created).toBeVisible();
  await created.getByRole('link').click();
  await expect(page.getByRole('heading', { name: 'Team standards', exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Team standards', exact: true })).toBeVisible();
  expect(state.crashes).toEqual([]);
});

test('knowledge base Spring collections distinguish loading, failure and empty results', async ({ page }) => {
  const state = await fixture(page, { signedIn: true, initialRoute: '/v2/enterprise-home?accountId=team-one' });
  let release;
  state.knowledgeGate = new Promise((resolve) => { release = resolve; });
  state.knowledgeStatus = 503;
  await page.getByRole('link', { name: 'Knowledge Base', exact: true }).click();
  await expect(page.getByText('Loading collections…', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'New collection', exact: true })).toBeDisabled();
  await expect(page.getByRole('heading', { name: 'No collections yet' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Create your first collection' })).toHaveCount(0);
  release();
  await expect(page.getByRole('alert')).toContainText('Unable to load collections');
  state.knowledgeStatus = 0;
  state.knowledgeGroups = { 'team-one': [] };
  await page.getByRole('button', { name: 'Retry collections' }).click();
  const emptyCollections = page.getByRole('region', { name: 'No collections yet' });
  await expect(emptyCollections).toBeVisible();
  await expect(page.getByRole('button', { name: 'New collection', exact: true })).toBeEnabled();
  await emptyCollections.getByRole('button', { name: 'Create your first collection' }).click();
  const dialog = page.getByRole('dialog', { name: 'Create collection' });
  await dialog.getByLabel('Collection name').fill('First collection');
  await dialog.getByRole('button', { name: 'Create collection', exact: true }).click();
  await expect(page.getByRole('link', { name: 'Open First collection' })).toBeVisible();
  const createRequest = state.knowledgeRequests.find((item) => item.method === 'POST');
  expect(JSON.parse(createRequest.body)).toEqual({ name: 'First collection', description: null });
  await expect(emptyCollections).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Knowledge Base', exact: true })).toBeFocused();
  expect(state.crashes).toEqual([]);
});

for (const status of [503, 403, 404]) {
  test(`knowledge base revalidates cached collections and handles HTTP ${status}`, async ({ page }) => {
    await page.clock.install();
    const state = await fixture(page, { signedIn: true, initialRoute: '/v2/enterprise-home/knowledge-base?accountId=team-one' });
    const cached = page.getByRole('link', { name: 'Open HR & company policies', exact: true });
    await expect(cached).toBeVisible();
    await page.getByRole('link', { name: 'Dashboard', exact: true }).click();
    state.knowledgeStatus = status;
    let release;
    state.knowledgeGate = new Promise((resolve) => { release = resolve; });
    await page.clock.fastForward(61_000);
    await page.getByRole('link', { name: 'Knowledge Base', exact: true }).click();
    try {
      await expect(cached).toBeVisible();
      await expect(page.getByText('Loading collections…', { exact: true })).toHaveCount(0);
      await expect.poll(() => state.knowledgeRequests.filter((item) => item.method === 'GET').length).toBe(2);
    } finally { release(); }
    await expect(page.getByRole('alert')).toContainText(status === 503 ? 'Unable to refresh collections' : 'Unable to load collections');
    await expect(cached).toHaveCount(status === 503 ? 1 : 0);
    state.knowledgeStatus = 0;
    state.knowledgeGroups['team-one'][0].name = 'Updated handbook';
    await page.getByRole('button', { name: 'Retry collections' }).click();
    await expect(page.getByRole('link', { name: 'Open Updated handbook', exact: true })).toBeVisible();
    await expect(cached).toHaveCount(0);
    expect(state.crashes).toEqual([]);
  });
}

test('knowledge base hides cached documents when the file list returns a workspace 404', async ({ page }) => {
  await page.clock.install();
  const state = await fixture(page, { signedIn: true, initialRoute: '/v2/enterprise-home/knowledge-base?accountId=team-one' });
  const document = page.getByRole('button', { name: 'View details for Employee handbook.pdf', exact: true });
  await expect(document).toBeVisible();
  await page.getByRole('link', { name: 'Dashboard', exact: true }).click();
  state.knowledgeFiles.listStatus = 404;
  await page.clock.fastForward(61_000);
  await page.getByRole('link', { name: 'Knowledge Base', exact: true }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Unable to load documents' })).toBeVisible();
  await expect(document).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Upload files', exact: true })).toHaveCount(0);
  state.knowledgeFiles.listStatus = 0;
  await page.getByRole('button', { name: 'Retry documents', exact: true }).click();
  await expect(document).toBeVisible();
  await expect(page.getByRole('button', { name: 'Upload files', exact: true })).toBeEnabled();
});

test('knowledge base members can upload into collections and cannot manage them', async ({ page }) => {
  await fixture(page, {
    signedIn: true, accounts: [{ ...enterprise, role: 'MEMBER' }],
    initialRoute: '/v2/enterprise-home/knowledge-base?accountId=team-one',
  });
  const collection = page.getByRole('link', { name: 'Open HR & company policies', exact: true });
  await expect(collection).toBeVisible();
  await expect(page.getByRole('button', { name: 'New collection', exact: true })).toHaveCount(0);
  const edit = page.getByRole('button', { name: 'Edit HR & company policies', exact: true });
  await expect(edit).toHaveCount(0);
  await collection.click();
  await expect(page.getByRole('heading', { name: 'HR & company policies', exact: true })).toBeVisible();
  await expect(edit).toHaveCount(0);
  await page.getByRole('button', { name: 'Upload files', exact: true }).click();
  const upload = page.getByRole('dialog', { name: 'Upload files', exact: true });
  await expect(upload.getByLabel('Collection', { exact: true })).toHaveValue('sample-hr');
});

test('knowledge base file deletion closes the preview and persists after reload', async ({ page }) => {
  const state = await fixture(page, {
    signedIn: true, accounts: [{ ...enterprise, role: 'ADMIN' }],
    initialRoute: '/v2/enterprise-home/knowledge-base?accountId=team-one&collectionId=sample-product',
  });
  const document = page.getByRole('button', { name: 'View details for API reference.md', exact: true });
  await document.click();
  const preview = page.getByRole('dialog', { name: 'API reference.md', exact: true });
  await preview.getByRole('button', { name: 'Expand preview', exact: true }).click();
  const previewDelete = preview.getByRole('button', { name: 'Delete file', exact: true });
  await previewDelete.click();
  const confirmation = page.getByRole('dialog', { name: 'Delete this file permanently?', exact: true });
  await expect(confirmation).toContainText('API reference.md');
  await expect(confirmation).toContainText('Knowledge Base and My Files');
  const cancel = confirmation.getByRole('button', { name: 'Cancel', exact: true });
  await expect(cancel).toBeFocused();
  await cancel.click();
  await expect(previewDelete).toBeFocused();
  expect(state.knowledgeFiles.deletes).toHaveLength(0);

  let release;
  state.knowledgeFiles.deleteGate = new Promise((resolve) => { release = resolve; });
  await previewDelete.click();
  try {
    await confirmation.getByRole('button', { name: 'Delete file', exact: true }).click();
    await expect(confirmation.getByRole('button', { name: 'Deleting…', exact: true })).toBeDisabled();
    await page.keyboard.press('Escape');
    await expect(confirmation).toBeVisible();
    await expect.poll(() => state.knowledgeFiles.deletes).toEqual([
      { accountId: 'team-one', fileId: 'api', auth: 'Bearer fixture-token' },
    ]);
  } finally { release(); }
  await expect(confirmation).toHaveCount(0);
  await expect(preview).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Product documentation', exact: true })).toBeFocused();
  await expect(document).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'All (2)', exact: true })).toBeVisible();

  await page.reload();
  await expect(page.getByRole('table', { name: 'Collection documents' })).toBeVisible();
  await expect(document).toHaveCount(0);
  await page.getByRole('link', { name: 'Back to collections', exact: true }).click();
  await expect(page.getByRole('article', { name: 'Product documentation', exact: true })).toContainText('2 documents');
  await expect(page.getByRole('article', { name: 'Customer support', exact: true })).toContainText('2 documents');
});

test('knowledge base file deletion follows each file permission for members', async ({ page }) => {
  const state = await fixture(page, {
    signedIn: true, accounts: [{ ...enterprise, role: 'MEMBER' }],
    initialRoute: '/v2/enterprise-home?accountId=team-one',
  });
  for (const { record } of state.knowledgeFiles.files('team-one')) record.canDelete = record.id === 'api';
  await page.getByRole('link', { name: 'Knowledge Base', exact: true }).click();
  const table = page.getByRole('table', { name: 'Knowledge Base documents' });
  await table.getByRole('button', { name: 'View details for Getting started.docx', exact: true }).click();
  const preview = page.getByRole('dialog', { name: 'Getting started.docx', exact: true });
  await expect(preview.getByRole('button', { name: 'Delete file', exact: true })).toHaveCount(0);
  await preview.getByRole('button', { name: 'Close preview', exact: true }).click();
  await expect(table.getByRole('button', { name: 'Delete Getting started.docx', exact: true })).toHaveCount(0);
  await table.getByRole('button', { name: 'Delete API reference.md', exact: true }).click();
  await page.getByRole('dialog', { name: 'Delete this file permanently?' }).getByRole('button', { name: 'Delete file', exact: true }).click();
  await expect(table.getByRole('button', { name: 'View details for API reference.md', exact: true })).toHaveCount(0);
  await expect(table.getByRole('button', { name: 'View details for Getting started.docx', exact: true })).toBeVisible();
});

test('knowledge base file deletion distinguishes failure from pending storage cleanup', async ({ page }) => {
  const state = await fixture(page, {
    signedIn: true, initialRoute: '/v2/enterprise-home/knowledge-base?accountId=team-one',
  });
  state.knowledgeFiles.deleteResponse = { status: 503, message: 'File service is temporarily unavailable.' };
  const trigger = page.getByRole('button', { name: 'Delete API reference.md', exact: true });
  await trigger.click();
  const confirmation = page.getByRole('dialog', { name: 'Delete this file permanently?', exact: true });
  const confirm = confirmation.getByRole('button', { name: 'Delete file', exact: true });
  await confirm.click();
  await expect(confirmation.getByRole('alert')).toHaveText('File service is temporarily unavailable.');
  expect(state.knowledgeFiles.files('team-one').some(({ record }) => record.id === 'api')).toBe(true);

  state.knowledgeFiles.deleteResponse = {
    status: 503, message: 'File deletion is pending cleanup. Retry the delete request later.', cleanupPending: true,
  };
  await confirm.click();
  await expect(confirmation).toHaveCount(0);
  await expect(trigger).toHaveCount(0);
  await expect(page.getByText('“API reference.md” is hidden while storage cleanup finishes.', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'All (7)', exact: true })).toBeVisible();
});

test('knowledge base collection deletion confirms file loss and resumes after reload', async ({ page }) => {
  await page.clock.install();
  const state = await fixture(page, {
    signedIn: true, accounts: [{ ...enterprise, role: 'ADMIN' }],
    initialRoute: '/v2/enterprise-home/knowledge-base?accountId=team-one',
  });
  const card = page.getByRole('article', { name: 'Customer support', exact: true });
  const trigger = card.getByRole('button', { name: 'Delete collection Customer support', exact: true });
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: 'Delete this collection permanently?', exact: true });
  await expect(dialog).toContainText('Customer support');
  await expect(dialog).toContainText('All files in this collection will be permanently deleted');
  await expect(dialog).toContainText('including files uploaded by other members');
  const cancel = dialog.getByRole('button', { name: 'Cancel', exact: true });
  await expect(cancel).toBeFocused();
  await cancel.click();
  await expect(trigger).toBeFocused();
  expect(state.collectionDeletionRequests).toHaveLength(0);

  await trigger.click();
  await dialog.getByRole('button', { name: 'Delete collection', exact: true }).click();
  await expect(card.getByText('Deleting…', { exact: false })).toBeVisible();
  expect(state.collectionDeletionRequests).toEqual([
    { accountId: 'team-one', groupId: 'sample-support', authorization: 'Bearer fixture-token' },
  ]);
  await expect(card.getByRole('button', { name: 'Edit Customer support', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Upload files', exact: true }).click();
  const upload = page.getByRole('dialog', { name: 'Upload files', exact: true });
  await expect(upload.getByRole('option', { name: 'Customer support', exact: true })).toHaveCount(0);
  await upload.getByRole('button', { name: 'Cancel', exact: true }).click();

  Object.assign(state.collectionDeletionJobs.get('team-one:sample-support'), { status: 'DELETING', deletedItems: 1, progress: 50 });
  await page.reload();
  await expect(card.getByText('1 of 2 files deleted', { exact: false })).toBeVisible();
  await card.getByRole('link', { name: 'Open Customer support', exact: true }).click();
  await expect(page.getByText('1 of 2 files deleted', { exact: false })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Upload files', exact: true })).toHaveCount(0);

  Object.assign(state.collectionDeletionJobs.get('team-one:sample-support'), { status: 'COMPLETED', deletedItems: 2, progress: 100 });
  await page.clock.fastForward(3500);
  await expect(page).toHaveURL(/knowledge-base\?accountId=team-one$/);
  await expect(card).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'All (6)', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'View details for Employee handbook.pdf', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'View details for Customer FAQ.docx', exact: true })).toHaveCount(0);
});

test('knowledge base collection deletion retries failed cleanup with the same API', async ({ page }) => {
  const state = await fixture(page, { signedIn: true, initialRoute: '/v2/enterprise-home?accountId=team-one' });
  state.collectionDeletionJobs.set('team-one:sample-support', {
    jobId: 'existing-job', groupId: 'sample-support', status: 'FAILED', totalItems: 2, deletedItems: 1, progress: 50,
  });
  await page.getByRole('link', { name: 'Knowledge Base', exact: true }).click();
  await page.getByRole('link', { name: 'Open Customer support', exact: true }).click();
  await expect(page.getByText('Deletion failed. Some files may already be gone.', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Upload files', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Retry deletion of Customer support', exact: true }).click();
  const retry = page.getByRole('dialog', { name: 'Retry collection deletion?', exact: true });
  await retry.getByRole('button', { name: 'Retry deletion', exact: true }).click();
  await expect(retry).toHaveCount(0);
  await expect(page.getByText('Deleting…', { exact: false })).toBeVisible();
  expect(state.collectionDeletionRequests).toHaveLength(1);
  expect(state.collectionDeletionJobs.get('team-one:sample-support')).toMatchObject({ jobId: 'existing-job', status: 'QUEUED' });
});

test('knowledge base collection deletion is visible to members as status only', async ({ page }) => {
  const state = await fixture(page, {
    signedIn: true, accounts: [{ ...enterprise, role: 'MEMBER' }],
    initialRoute: '/v2/enterprise-home?accountId=team-one',
  });
  state.collectionDeletionJobs.set('team-one:sample-support', {
    jobId: 'existing-job', groupId: 'sample-support', status: 'FAILED', totalItems: 2, deletedItems: 1, progress: 50,
  });
  await page.getByRole('link', { name: 'Knowledge Base', exact: true }).click();
  await expect(page.getByRole('button', { name: /^Delete collection/ })).toHaveCount(0);
  await page.getByRole('link', { name: 'Open Customer support', exact: true }).click();
  await expect(page.getByText('Deletion failed. Some files may already be gone.', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Retry deletion/ })).toHaveCount(0);
  expect(state.collectionDeletionRequests).toHaveLength(0);
});

test('knowledge base navigation creates and lists saved collections', async ({ page }) => {
  const state = await fixture(page, { signedIn: true, initialRoute: '/v2/enterprise-home?accountId=team-one' });
  const writes = [];
  page.on('request', (request) => { if (['POST', 'PATCH', 'PUT', 'DELETE'].includes(request.method())) writes.push(request.url()); });
  await page.getByRole('navigation', { name: 'Enterprise navigation' }).getByRole('link', { name: 'Knowledge Base', exact: true }).click();
  await expect(page).toHaveURL(/\/v2\/enterprise-home\/knowledge-base\?accountId=team-one$/);
  await expect(page.getByRole('heading', { name: 'Knowledge Base', exact: true })).toBeVisible();
  await expect(page.getByRole('article')).toHaveCount(3);
  await page.getByRole('button', { name: 'New collection', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Create collection', exact: true });
  await expect(dialog.getByLabel('Collection name')).toBeFocused();
  await dialog.getByRole('button', { name: 'Create collection', exact: true }).click();
  await expect(dialog.getByRole('alert')).toHaveText('Enter a collection name.');
  await dialog.getByLabel('Collection name').fill('  hr & COMPANY policies  ');
  await dialog.getByRole('button', { name: 'Create collection', exact: true }).click();
  await expect(dialog.getByRole('alert')).toContainText('already exists');
  await dialog.getByLabel('Collection name').fill('  Engineering handbook  ');
  await dialog.getByLabel('Description').fill('  Team practices and architecture notes.  ');
  await dialog.getByRole('button', { name: 'Create collection', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  const collection = page.getByRole('article', { name: 'Engineering handbook', exact: true });
  await expect(collection).toContainText('Team practices and architecture notes.');
  await expect(collection).toContainText('0 documents');
  await expect(page.getByRole('heading', { name: 'Collections (4)', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'New collection', exact: true })).toBeFocused();
  expect(writes.filter((url) => !url.includes('/knowledge-groups'))).toEqual([]);
  expect(state.crashes).toEqual([]);
  await page.screenshot({ path: '/tmp/airabook-knowledge-base-light.png' });
});

test('knowledge base reference layout filters saved files and offers uploads', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1400 });
  const state = await fixture(page, { signedIn: true, initialRoute: '/v2/enterprise-home/knowledge-base?accountId=team-one' });
  await expect(page.getByRole('button', { name: 'Upload files', exact: true })).toBeEnabled();
  const table = page.getByRole('table', { name: 'Knowledge Base documents' });
  // On a laptop every column fits, and a short list has no pager.
  expect(await table.locator('..').evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
  await expect(page.getByRole('group', { name: 'File list pagination' })).toHaveCount(0);
  await expect(table.getByRole('row')).toHaveCount(9);
  // On a phone the table scrolls sideways, but the file names stay readable.
  await page.setViewportSize({ width: 390, height: 844 });
  const name = table.getByRole('button', { name: 'View details for Employee handbook.pdf', exact: true });
  expect(await name.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.setViewportSize({ width: 1440, height: 1400 });
  await page.getByRole('button', { name: 'Processing (2)', exact: true }).click();
  await expect(table.getByRole('row')).toHaveCount(3);
  await expect(table).toContainText('Leave policy.pdf');
  await page.getByRole('button', { name: 'Failed (1)', exact: true }).click();
  await expect(table.getByRole('row')).toHaveCount(2);
  await expect(table).toContainText('Code of conduct.pdf');
  await page.getByRole('button', { name: 'All (8)', exact: true }).click();
  await page.getByLabel('Search files', { exact: true }).fill('handbook');
  await expect(table.getByRole('row')).toHaveCount(2);
  await page.getByRole('button', { name: 'Filter', exact: true }).click();
  await page.getByRole('menuitemradio', { name: 'Word document', exact: true }).click();
  await expect(table.getByText('No files found', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Clear file filters' }).click();
  await expect(table.getByRole('row')).toHaveCount(9);
  await table.locator('..').locator('..').screenshot({ path: '/tmp/airabook-knowledge-files-table.png', animations: 'disabled' });
  await page.getByRole('button', { name: 'New collection', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Create collection', exact: true })).toBeVisible();
  await page.screenshot({ path: '/tmp/airabook-create-collection-desktop.png' });
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(page.locator('[role="dialog"]')).toHaveCount(0);
  await page.screenshot({ path: '/tmp/airabook-knowledge-base-reference.png', fullPage: true, animations: 'disabled' });
  expect(state.crashes).toEqual([]);
});

test('knowledge base document table sorts metadata, pages results, and opens a preview', async ({ page }) => {
  const state = await fixture(page, { signedIn: true, initialRoute: '/v2/enterprise-home?accountId=team-one' });
  const files = state.knowledgeFiles.files('team-one');
  const markdown = files.find(({ record }) => record.id === 'api');
  for (const [index, size] of [104, 55, 12, 204].entries()) {
    const name = `Table fixture ${index + 1}.md`;
    files.push({
      record: { ...markdown.record, id: `table-${index + 1}`, name, sizeBytes: size * 1024 },
      content: '# Table fixture preview',
    });
  }
  await page.getByRole('link', { name: 'Knowledge Base', exact: true }).click();
  const table = page.getByRole('table', { name: 'Knowledge Base documents' });
  await expect(table.locator('thead th')).toHaveText(['Name', 'Collection', 'Size', 'Uploaded', 'Status', 'Read', 'Chatbot', '']);
  await expect(page.getByText('Showing 1–12 of 12', { exact: true })).toBeVisible();

  const pagination = page.getByRole('group', { name: 'File list pagination' });
  await pagination.getByLabel('Rows').selectOption('10');
  await expect(page.getByText('Showing 1–10 of 12', { exact: true })).toBeVisible();
  await pagination.getByRole('button', { name: 'Next page' }).click();
  await expect(page.getByText('Showing 11–12 of 12', { exact: true })).toBeVisible();
  await expect(pagination.getByRole('button', { name: 'Next page' })).toBeDisabled();
  await pagination.getByRole('button', { name: 'Previous page' }).click();
  await expect(pagination.getByRole('button', { name: 'Previous page' })).toBeDisabled();

  await table.getByRole('button', { name: 'Sort by Size', exact: true }).click();
  await expect(table.getByRole('columnheader', { name: 'Sort by Size, ascending' })).toHaveAttribute('aria-sort', 'ascending');
  await expect(table.getByRole('row').nth(1)).toContainText('4 KB');
  await table.getByRole('button', { name: 'Sort by Size, ascending', exact: true }).click();
  const first = table.getByRole('row').nth(1);
  await expect(first).toContainText('204 KB');
  await expect(first).toContainText('Product documentation');
  await expect(first).toContainText('Ready');
  const preview = first.getByRole('button', { name: 'Preview Table fixture 4.md', exact: true });
  await preview.click();
  const details = page.getByRole('dialog', { name: 'Table fixture 4.md', exact: true });
  await expect(details.getByRole('heading', { name: 'Table fixture preview', exact: true })).toBeVisible();
  await details.getByRole('button', { name: 'Close preview', exact: true }).click();
  await expect(preview).toBeFocused();

  await pagination.getByRole('button', { name: 'Next page' }).click();
  await page.getByRole('searchbox', { name: 'Search files' }).fill('Table fixture');
  await expect(page.getByText('Showing 1–4 of 4', { exact: true })).toBeVisible();
  await expect(pagination).toContainText('Page 1 of 1');
});

test('knowledge base manual indexing lets a member start a saved file and tracks it across reload', async ({ page }) => {
  await page.clock.install();
  const state = await fixture(page, {
    signedIn: true, accounts: [{ ...enterprise, role: 'MEMBER' }],
    initialRoute: '/v2/enterprise-home?accountId=team-one',
  });
  const { record } = state.knowledgeFiles.files('team-one').find((file) => file.record.id === 'api');
  record.canDelete = false;
  record.vectorization = { enabled: false, status: 'NOT_STARTED' };
  await page.getByRole('link', { name: 'Knowledge Base', exact: true }).click();
  const table = page.getByRole('table', { name: 'Knowledge Base documents' });
  const row = table.getByRole('row').filter({ hasText: 'API reference.md' });
  await expect(row).toContainText('Not read');
  expect(state.knowledgeFiles.indexRequests).toHaveLength(0);
  await row.getByRole('button', { name: 'Preview API reference.md', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'API reference.md', exact: true });
  await expect(dialog.getByRole('button', { name: 'Delete file', exact: true })).toHaveCount(0);
  let release;
  state.knowledgeFiles.indexGate = new Promise((resolve) => { release = resolve; });
  await dialog.getByRole('button', { name: 'Index for AI search', exact: true }).click();
  try {
    await expect(dialog.getByRole('button', { name: 'Starting indexing…', exact: true })).toBeDisabled();
    await expect.poll(() => state.knowledgeFiles.indexRequests).toEqual([
      { accountId: 'team-one', fileId: 'api', auth: 'Bearer fixture-token', action: '/vectorize', body: {} },
    ]);
  } finally { release(); }
  await expect(dialog.getByRole('status').filter({ hasText: 'Processing' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Close preview', exact: true }).click();
  await expect(row).toContainText('Processing');
  const metadataReads = () => state.knowledgeFiles.reads.filter(({ fileId, action }) => fileId === 'api' && !action).length;
  await expect.poll(metadataReads).toBeGreaterThan(0);
  const beforeReload = metadataReads();
  await page.reload();
  await expect(row).toContainText('Processing');
  await expect.poll(metadataReads).toBeGreaterThan(beforeReload);

  record.vectorization = { enabled: true, status: 'READY' };
  await page.clock.fastForward(3500);
  await expect(row).toContainText('Ready');
  await row.getByRole('button', { name: 'Preview API reference.md', exact: true }).click();
  await expect(dialog.getByRole('status').filter({ hasText: 'Ready' })).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Index for AI search', exact: true })).toHaveCount(0);
  const settledReads = metadataReads();
  await page.clock.fastForward(7000);
  expect(metadataReads()).toBe(settledReads);
  expect(state.knowledgeFiles.indexRequests).toHaveLength(1);
});

test('knowledge base row indexing starts and retries from the pinned document actions', async ({ page }) => {
  await page.clock.install();
  const state = await fixture(page, {
    signedIn: true, accounts: [{ ...enterprise, role: 'MEMBER' }],
    initialRoute: '/v2/enterprise-home?accountId=team-one',
  });
  const files = state.knowledgeFiles.files('team-one');
  const { record } = files.find((file) => file.record.id === 'api');
  record.canDelete = false;
  record.vectorization = { enabled: false, status: 'NOT_STARTED' };
  await page.getByRole('link', { name: 'Knowledge Base', exact: true }).click();
  await page.getByRole('link', { name: 'Open Product documentation', exact: true }).click();
  const table = page.getByRole('table', { name: 'Collection documents' });
  const row = table.getByRole('row').filter({ hasText: 'API reference.md' });
  const read = row.getByRole('switch', { name: 'Read API reference.md', exact: true });
  await expect(read).toBeEnabled();
  await expect(read).not.toBeChecked();
  await expect(table.getByRole('switch', { name: 'Read Getting started.docx', exact: true })).toBeChecked();
  await read.click();
  await expect(read).toBeChecked();
  await expect(read).toBeDisabled();
  await expect(row).toContainText('Processing');

  const metadataReads = () => state.knowledgeFiles.reads.filter(({ fileId, action }) => fileId === 'api' && !action).length;
  await expect.poll(metadataReads).toBeGreaterThan(0);
  record.vectorization = { enabled: true, status: 'FAILED', message: 'Indexing failed for this file.' };
  await page.clock.fastForward(3500);
  await expect(row).toContainText('This file couldn’t be read.');
  const retry = row.getByRole('button', { name: 'Try again: read API reference.md', exact: true });
  await expect(retry).toBeEnabled();
  const beforeRetry = metadataReads();
  await retry.click();
  await expect(row).toContainText('Processing');
  await expect(retry).toHaveCount(0);
  await expect.poll(metadataReads).toBeGreaterThan(beforeRetry);
  record.vectorization = { enabled: true, status: 'READY' };
  await page.clock.fastForward(3500);
  await expect(row).toContainText('Ready');
  await expect(read).toBeChecked();
  await expect(read).toBeDisabled();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(state.knowledgeFiles.reads.some(({ fileId, action }) => fileId === 'api' && action === '/content')).toBe(false);
  expect(state.knowledgeFiles.indexRequests).toEqual(['/vectorize', '/vectorize/retry'].map((action) => ({
    accountId: 'team-one', fileId: 'api', auth: 'Bearer fixture-token', action, body: {},
  })));

  await page.setViewportSize({ width: 390, height: 844 });
  const scrollArea = table.locator('..');
  await scrollArea.evaluate((element) => { element.scrollLeft = 0; });
  const preview = row.getByRole('button', { name: 'Preview API reference.md', exact: true });
  const before = await preview.boundingBox();
  await scrollArea.evaluate((element) => { element.scrollLeft = element.scrollWidth; });
  expect((await preview.boundingBox()).x).toBeCloseTo(before.x, 0);
  await expect(read).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('knowledge base indexes a Word document from its Read switch', async ({ page }) => {
  await page.clock.install();
  const state = await fixture(page, { signedIn: true, initialRoute: '/v2/enterprise-home?accountId=team-one' });
  const { record } = state.knowledgeFiles.files('team-one').find((file) => file.record.id === 'start');
  record.vectorization = { enabled: false, status: 'NOT_STARTED' };
  await page.getByRole('link', { name: 'Knowledge Base', exact: true }).click();
  await page.getByRole('link', { name: 'Open Product documentation', exact: true }).click();
  const row = page.getByRole('table', { name: 'Collection documents' }).getByRole('row').filter({ hasText: 'Getting started.docx' });
  const read = row.getByRole('switch', { name: 'Read Getting started.docx', exact: true });
  await expect(row).toContainText('Not read');
  await expect(read).toBeEnabled();
  await expect(read).not.toBeChecked();
  await read.click();
  await expect(read).toBeChecked();
  await expect(row).toContainText('Processing');
  record.vectorization = { enabled: true, status: 'READY' };
  await page.clock.fastForward(3500);
  await expect(row).toContainText('Ready');
  expect(state.knowledgeFiles.indexRequests).toEqual([{
    accountId: 'team-one', fileId: 'start', auth: 'Bearer fixture-token', action: '/vectorize', body: {},
  }]);
});

test('knowledge base manual indexing retries a failed PDF and leaves Word preview available', async ({ page }) => {
  await page.clock.install();
  const state = await fixture(page, { signedIn: true, initialRoute: '/v2/enterprise-home?accountId=team-one' });
  const file = state.knowledgeFiles.files('team-one').find(({ record }) => record.id === 'conduct');
  file.record.vectorization.message = 'The indexing worker could not finish this file.';
  file.content = knowledgePreviewPdf();
  await page.getByRole('link', { name: 'Knowledge Base', exact: true }).click();
  await page.getByRole('link', { name: 'Open HR & company policies', exact: true }).click();
  await page.getByRole('button', { name: 'View details for Code of conduct.pdf', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Code of conduct.pdf', exact: true });
  await expect(dialog.getByText('The indexing worker could not finish this file.', { exact: true })).toBeVisible();
  const retry = dialog.getByRole('button', { name: 'Retry indexing', exact: true });
  state.knowledgeFiles.indexResponse = {
    status: 503, body: { error: 'Service Unavailable', message: 'The indexing service is temporarily unavailable.' },
  };
  await retry.click();
  await expect(dialog.getByRole('alert')).toHaveText('The indexing service is temporarily unavailable.');
  await expect(retry).toBeEnabled();
  state.knowledgeFiles.indexResponse = null;
  await retry.click();
  await expect(dialog.getByRole('status').filter({ hasText: 'Processing' })).toBeVisible();
  expect(state.knowledgeFiles.indexRequests.map(({ action }) => action)).toEqual(['/vectorize/retry', '/vectorize/retry']);
  await expect.poll(() => state.knowledgeFiles.reads.some(({ fileId, action }) => fileId === 'conduct' && !action)).toBe(true);
  file.record.vectorization = { enabled: true, status: 'READY' };
  await page.clock.fastForward(3500);
  await expect(dialog.getByRole('status').filter({ hasText: 'Ready' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Close preview', exact: true }).click();

  await page.getByRole('link', { name: 'Back to collections', exact: true }).click();
  await page.getByRole('button', { name: 'View details for Getting started.docx', exact: true }).click();
  const word = page.getByRole('dialog', { name: 'Getting started.docx', exact: true });
  await expect(word.getByText('Text preview', { exact: true })).toBeVisible();
  await expect(word.getByRole('button', { name: /Index for AI search|Retry indexing/ })).toHaveCount(0);
});

test('knowledge base search, cancellation, and optional description work', async ({ page }) => {
  await fixture(page, { signedIn: true, initialRoute: '/v2/enterprise-home/knowledge-base?accountId=team-one' });
  await page.getByLabel('Search collections').fill('troubleshooting');
  await expect(page.getByRole('article')).toHaveCount(1);
  await expect(page.getByRole('article', { name: 'Customer support', exact: true })).toBeVisible();
  await page.getByLabel('Search collections').fill('no matching collection');
  await expect(page.getByRole('heading', { name: 'No collections found' })).toBeVisible();
  await page.getByRole('button', { name: 'Clear search' }).click();
  await expect(page.getByRole('article')).toHaveCount(3);
  await page.getByRole('button', { name: 'New collection', exact: true }).click();
  await page.getByRole('dialog').getByLabel('Collection name').fill('Discarded collection');
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Create collection' })).toHaveCount(0);
  await expect(page.getByRole('article')).toHaveCount(3);
  await page.getByRole('button', { name: 'New collection', exact: true }).click();
  await expect(page.getByRole('dialog').getByLabel('Collection name')).toHaveValue('');
  await expect(page.getByRole('dialog').getByLabel('Collection name')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByLabel('Search collections').fill('does not match');
  await page.getByRole('button', { name: 'New collection', exact: true }).click();
  await page.getByRole('dialog').getByLabel('Collection name').fill('Legal');
  await page.getByRole('dialog').getByLabel('Description').fill('   ');
  await page.getByRole('dialog').getByRole('button', { name: 'Create collection', exact: true }).click();
  await expect(page.getByLabel('Search collections')).toHaveValue('');
  await expect(page.getByRole('article', { name: 'Legal', exact: true })).toContainText('0 documents');
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Knowledge Base', exact: true })).toBeVisible();
  await expect(page.getByRole('article')).toHaveCount(4);
  await expect(page.getByRole('article', { name: 'Legal', exact: true })).toHaveCount(1);
});

for (const theme of ['light', 'dark', 'matrix']) {
  test(`knowledge base collection list and grid views work in ${theme} theme`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1100 });
    const state = await fixture(page, { signedIn: true, theme, initialRoute: '/v2/enterprise-home/knowledge-base?accountId=team-one' });
    const views = page.getByRole('group', { name: 'Collection view', exact: true });
    await expect(views.getByRole('button', { name: 'Grid view', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await views.getByRole('button', { name: 'List view', exact: true }).focus();
    await page.keyboard.press('Enter');
    await expect(views.getByRole('button', { name: 'List view', exact: true })).toHaveAttribute('aria-pressed', 'true');
    const cards = page.getByRole('article');
    await expect(cards).toHaveCount(3);
    const first = await cards.nth(0).boundingBox();
    const second = await cards.nth(1).boundingBox();
    expect(first.x).toBeCloseTo(second.x, 0);
    expect(second.y).toBeGreaterThan(first.y + first.height);
    await page.getByRole('region', { name: 'Collections (3)', exact: true }).screenshot({ path: `/tmp/airabook-collection-list-${theme}.png`, animations: 'disabled' });
    await page.getByLabel('Search collections').fill('troubleshooting');
    await expect(cards).toHaveCount(1);
    await page.getByRole('link', { name: 'Open Customer support', exact: true }).click();
    await expect(page).toHaveURL(/collectionId=sample-support/);
    await page.getByRole('link', { name: 'Back to collections', exact: true }).click();
    await expect(views.getByRole('button', { name: 'List view', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await page.getByLabel('Search collections').fill('');
    await expect(cards).toHaveCount(3);
    await views.getByRole('button', { name: 'Grid view', exact: true }).click();
    await expect(views.getByRole('button', { name: 'List view', exact: true })).toHaveAttribute('aria-pressed', 'false');
    const gridFirst = await cards.nth(0).boundingBox();
    const gridSecond = await cards.nth(1).boundingBox();
    expect(gridFirst.y).toBeCloseTo(gridSecond.y, 0);
    await page.setViewportSize({ width: 390, height: 844 });
    await views.getByRole('button', { name: 'List view', exact: true }).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await cards.first().screenshot({ path: `/tmp/airabook-collection-list-${theme}-mobile.png`, animations: 'disabled' });
    expect(state.crashes).toEqual([]);
  });

  test(`knowledge base fits mobile and uses the ${theme} enterprise theme`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const state = await fixture(page, { signedIn: true, theme, initialRoute: '/v2/enterprise-home?accountId=team-one' });
    await page.getByRole('button', { name: 'Open enterprise navigation' }).click();
    await page.getByRole('link', { name: 'Knowledge Base', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Knowledge Base', exact: true })).toBeVisible();
    await expect(page.locator('html')).toHaveClass(new RegExp(`theme-${theme}`));
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: `/tmp/airabook-knowledge-base-${theme}-mobile.png` });
    await page.getByRole('button', { name: 'New collection', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    const bounds = await dialog.boundingBox();
    expect(bounds.x).toBeGreaterThanOrEqual(0);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(390);
    await dialog.getByLabel('Collection name').fill('Mobile collection');
    await page.screenshot({ path: `/tmp/airabook-create-collection-${theme}-mobile.png` });
    await dialog.getByRole('button', { name: 'Create collection', exact: true }).click();
    await expect(page.getByRole('article', { name: 'Mobile collection', exact: true })).toBeVisible();
    expect(state.crashes).toEqual([]);
  });
}

const folderShortcutName = 'Browse collection files and switch collections';

test('knowledge base folder tree expands and previews another collection with hover and keyboard', async ({ page }) => {
  const state = await fixture(page, { signedIn: true, initialRoute: '/v2/enterprise-home/knowledge-base?accountId=team-one&collectionId=sample-hr' });
  const folder = page.getByRole('button', { name: folderShortcutName });
  const shortcuts = page.getByRole('region', { name: 'Collection shortcuts' });
  const hrFolder = shortcuts.getByRole('button', { name: 'HR & company policies', exact: true });
  const hrFiles = shortcuts.getByRole('list', { name: 'Files in HR & company policies', exact: true });
  const handbook = hrFiles.getByRole('button', { name: 'Employee handbook.pdf', exact: true });
  const supportFolder = shortcuts.getByRole('button', { name: 'Customer support', exact: true });
  const supportFiles = shortcuts.getByRole('list', { name: 'Files in Customer support', exact: true });
  const heading = page.getByRole('heading', { name: 'HR & company policies', exact: true });
  await expect(folder).toHaveAttribute('aria-expanded', 'false');
  await folder.hover();
  await expect(shortcuts).toBeVisible();
  await expect(heading).toBeFocused();
  await expect(hrFolder).toHaveAttribute('aria-current', 'page');
  await expect(hrFolder).toHaveAttribute('aria-expanded', 'true');
  await expect(supportFolder).toHaveAttribute('aria-expanded', 'false');
  await expect(supportFiles).toHaveCount(0);
  await page.mouse.move(0, 0);
  await expect(shortcuts).toHaveCount(0);
  await folder.hover();
  await handbook.hover();
  await expect(shortcuts).toBeVisible();
  await handbook.click();
  const preview = page.getByRole('dialog', { name: 'Employee handbook.pdf', exact: true });
  await expect(preview.locator('iframe')).toHaveAttribute('src', /^blob:/);
  await preview.getByRole('button', { name: 'Close preview', exact: true }).click();
  await expect(folder).toBeFocused();
  await expect(folder).toHaveAttribute('aria-expanded', 'false');
  await expect(page).toHaveURL(/accountId=team-one&collectionId=sample-hr/);

  await folder.press('Enter');
  await page.keyboard.press('Tab');
  await expect(hrFolder).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(handbook).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(shortcuts).toHaveCount(0);
  await expect(folder).toBeFocused();
  await folder.press('Space');
  await supportFolder.press('Enter');
  await expect(supportFolder).toHaveAttribute('aria-expanded', 'true');
  await expect(hrFiles).toBeVisible();
  await supportFiles.getByRole('button', { name: 'Customer FAQ.docx', exact: true }).click();
  const supportPreview = page.getByRole('dialog', { name: 'Customer FAQ.docx', exact: true });
  await expect(supportPreview.getByRole('region', { name: 'Document information' })).toContainText('Customer support');
  await expect(supportPreview.getByRole('region', { name: 'Document preview' })).toContainText('How do I organize documents?');
  await expect(page).toHaveURL(/accountId=team-one&collectionId=sample-hr/);
  await supportPreview.getByRole('button', { name: 'Close preview', exact: true }).click();
  await expect(folder).toBeFocused();
  await folder.press('Space');
  await expect(supportFiles).toBeVisible();
  await supportFolder.click();
  await expect(supportFiles).toHaveCount(0);
  await shortcuts.getByRole('link', { name: 'Open Customer support', exact: true }).click();
  await expect(page).toHaveURL(/accountId=team-one&collectionId=sample-support/);
  await expect(page.getByRole('heading', { name: 'Customer support', exact: true })).toBeFocused();
  await expect(folder).toHaveAttribute('aria-expanded', 'false');
  await page.goBack();
  await expect(heading).toBeFocused();
  expect(state.crashes).toEqual([]);
});

test.describe('knowledge base folder tree on touch screens', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

  test('tap opens the folder, previews a file, and switches collection', async ({ page }) => {
    const state = await fixture(page, { signedIn: true, initialRoute: '/v2/enterprise-home/knowledge-base?accountId=team-one&collectionId=sample-support' });
    const folder = page.getByRole('button', { name: folderShortcutName });
    const shortcuts = page.getByRole('region', { name: 'Collection shortcuts' });
    await folder.tap();
    await expect(shortcuts).toBeVisible();
    const bounds = await shortcuts.boundingBox();
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(390);
    await expect(shortcuts.getByRole('list', { name: 'Files in Customer support', exact: true }).getByRole('button', { name: 'Customer FAQ.docx', exact: true })).toBeVisible();
    await shortcuts.getByRole('button', { name: 'Product documentation', exact: true }).tap();
    await shortcuts.getByRole('list', { name: 'Files in Product documentation', exact: true }).getByRole('button', { name: 'API reference.md', exact: true }).tap();
    const preview = page.getByRole('dialog', { name: 'API reference.md', exact: true });
    await expect(preview.getByRole('region', { name: 'Document preview' })).toContainText('Requests require an authenticated account.');
    await expect(page).toHaveURL(/accountId=team-one&collectionId=sample-support/);
    await preview.getByRole('button', { name: 'Close preview', exact: true }).tap();
    await expect(folder).toHaveAttribute('aria-expanded', 'false');
    await folder.tap();
    await page.getByRole('navigation', { name: 'Knowledge Base breadcrumb' }).getByText('Customer support', { exact: true }).tap();
    await expect(shortcuts).toHaveCount(0);
    await folder.tap();
    await shortcuts.getByRole('link', { name: 'Open Product documentation', exact: true }).tap();
    await expect(page).toHaveURL(/accountId=team-one&collectionId=sample-product/);
    await folder.tap();
    await expect(shortcuts.getByRole('button', { name: 'API reference.md', exact: true })).toBeVisible();
    await expect(shortcuts.getByRole('button', { name: 'Customer FAQ.docx', exact: true })).toHaveCount(0);
    expect(state.crashes).toEqual([]);
  });
});

test('knowledge base waits for workspace access and supports retry', async ({ page }) => {
  const state = await fixture(page, { signedIn: true, initialRoute: '/v2/enterprise-home/knowledge-base?accountId=team-one', failMe: true });
  await expect(page.getByRole('button', { name: 'Retry workspace access' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'New collection', exact: true })).toHaveCount(0);
  state.failMe = false;
  await page.getByRole('button', { name: 'Retry workspace access' }).click();
  await expect(page.getByRole('heading', { name: 'Knowledge Base', exact: true })).toBeVisible();
});

test('knowledge base rejects an unauthorized workspace before loading its data', async ({ page }) => {
  const state = await fixture(page, { signedIn: true, accounts: [personal], initialRoute: '/v2/enterprise-home/knowledge-base?accountId=team-one' });
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole('heading', { name: 'Dashboard page', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Knowledge Base', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'New collection', exact: true })).toHaveCount(0);
  expect(state.knowledgeRequests ?? []).toEqual([]);
  expect(state.knowledgeFiles.reads).toEqual([]);
});

test('knowledge base preview resets when switching organizations and stays out of Personal navigation', async ({ page }) => {
  const second = { ...enterprise, id: 'team-two', name: 'Second Team' };
  const state = await fixture(page, { signedIn: true, accounts: [personal, enterprise, second], initialRoute: '/v2/enterprise-home/knowledge-base?accountId=team-one' });
  await page.getByRole('button', { name: 'New collection', exact: true }).click();
  await page.getByRole('dialog').getByLabel('Collection name').fill('First team collection');
  await page.getByRole('dialog').getByRole('button', { name: 'Create collection', exact: true }).click();
  await openProfileWorkspaces(page);
  await page.getByRole('menuitemradio', { name: 'Second Team' }).click();
  await page.getByRole('link', { name: 'Knowledge Base', exact: true }).click();
  await expect(page).toHaveURL(/knowledge-base\?accountId=team-two$/);
  await expect(page.getByRole('article')).toHaveCount(3);
  await expect(page.getByText('First team collection', { exact: true })).toHaveCount(0);
  await openProfileWorkspaces(page);
  await page.getByRole('menuitemradio', { name: 'Airabook Team' }).click();
  await page.getByRole('link', { name: 'Knowledge Base', exact: true }).click();
  await expect(page.getByRole('link', { name: 'Open First team collection', exact: true })).toBeVisible();
  expect(state.knowledgeRequests.filter((item) => item.method === 'GET').map((item) => new URL(item.url).pathname)).toEqual([
    '/api/v1/accounts/team-one/knowledge-groups',
    '/api/v1/accounts/team-two/knowledge-groups',
  ]);
  await openProfileWorkspaces(page);
  await page.getByRole('menuitemradio', { name: 'Personal account' }).click();
  await expect(page.getByRole('navigation', { name: 'Personal navigation' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Knowledge Base', exact: true })).toHaveCount(0);
});

test('knowledge base collection opens by keyboard and scopes documents and filters', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1100 });
  const state = await fixture(page, { signedIn: true, initialRoute: '/v2/enterprise-home/knowledge-base?accountId=team-one' });
  const link = page.getByRole('link', { name: 'Open HR & company policies', exact: true });
  await link.focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/accountId=team-one&collectionId=sample-hr$/);
  await expect(page.getByRole('heading', { name: 'HR & company policies', exact: true })).toBeFocused();
  await expect(page.getByText('Employee handbook, workplace policies, and onboarding resources for the team.', { exact: true })).toBeVisible();
  const table = page.getByRole('table', { name: 'Collection documents' });
  await expect(table.getByRole('row')).toHaveCount(4);
  await expect(table).toContainText('Employee handbook.pdf');
  await expect(table).not.toContainText('Getting started.docx');
  await expect(page.getByRole('button', { name: 'Ready (1)', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Processing (1)', exact: true }).click();
  await expect(table.getByRole('row')).toHaveCount(2);
  await expect(table).toContainText('Leave policy.pdf');
  await page.getByLabel('Search files', { exact: true }).fill('handbook');
  await expect(table.getByText('No files found', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Clear file filters' }).click();
  await expect(table.getByRole('row')).toHaveCount(4);
  await expect(page.getByRole('button', { name: 'Upload files', exact: true })).toBeEnabled();
  await page.screenshot({ path: '/tmp/airabook-collection-detail-desktop.png', animations: 'disabled' });
  await page.reload();
  await expect(page.getByRole('heading', { name: 'HR & company policies', exact: true })).toBeVisible();
  await expect(table.getByRole('row')).toHaveCount(4);
  await page.getByRole('link', { name: 'Back to collections', exact: true }).click();
  await expect(page).toHaveURL(/knowledge-base\?accountId=team-one$/);
  await expect(page.getByRole('heading', { name: 'Knowledge Base', exact: true })).toBeFocused();
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'HR & company policies', exact: true })).toBeVisible();
  await page.goForward();
  await page.getByRole('link', { name: 'Open Product documentation', exact: true }).click();
  await expect(page.getByRole('table', { name: 'Collection documents' })).toContainText('Getting started.docx');
  await expect(page.getByRole('table', { name: 'Collection documents' })).not.toContainText('Leave policy.pdf');
  expect(state.crashes).toEqual([]);
});

test('knowledge base new collection has an empty detail view and stays available on return', async ({ page }) => {
  const state = await fixture(page, { signedIn: true, initialRoute: '/v2/enterprise-home/knowledge-base?accountId=team-one' });
  await page.getByRole('button', { name: 'New collection', exact: true }).click();
  await page.getByRole('dialog').getByLabel('Collection name').fill('Engineering playbook');
  await page.getByRole('dialog').getByLabel('Description').fill('Team architecture decisions.');
  await page.getByRole('dialog').getByRole('button', { name: 'Create collection', exact: true }).click();
  await page.getByRole('link', { name: 'Open Engineering playbook', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Engineering playbook', exact: true })).toBeVisible();
  await expect(page.getByText('Team architecture decisions.', { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'No documents yet', exact: true })).toBeVisible();
  await expect(page.getByRole('table')).toHaveCount(0);
  await page.getByRole('button', { name: folderShortcutName }).hover();
  await expect(page.getByRole('list', { name: 'Files in Engineering playbook', exact: true })).toHaveText('No files in this collection');
  await page.keyboard.press('Escape');
  await page.getByRole('link', { name: 'Back to collections', exact: true }).click();
  await expect(page.getByRole('article')).toHaveCount(4);
  await page.getByRole('link', { name: 'Open Engineering playbook', exact: true }).click();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Engineering playbook', exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: 'No documents yet' }).getByRole('button', { name: 'Add documents' })).toBeVisible();
  await page.getByRole('link', { name: 'Back to collections', exact: true }).click();
  await expect(page.getByRole('article')).toHaveCount(4);
  expect(state.crashes).toEqual([]);
});

test('knowledge base unknown collection recovers without displaying other documents', async ({ page }) => {
  await fixture(page, { signedIn: true, initialRoute: '/v2/enterprise-home/knowledge-base?accountId=team-one&collectionId=missing' });
  await expect(page.getByRole('heading', { name: 'Collection unavailable', exact: true })).toBeVisible();
  await expect(page.getByRole('table')).toHaveCount(0);
  await page.getByRole('navigation', { name: 'Knowledge Base breadcrumb' }).getByRole('link', { name: 'Knowledge Base', exact: true }).click();
  await expect(page).toHaveURL(/knowledge-base\?accountId=team-one$/);
  await expect(page.getByRole('article')).toHaveCount(3);
});

for (const theme of ['light', 'dark', 'matrix']) {
  test(`knowledge base collection detail fits mobile in ${theme} theme`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const state = await fixture(page, { signedIn: true, theme, initialRoute: '/v2/enterprise-home/knowledge-base?accountId=team-one&collectionId=sample-support' });
    await expect(page.getByRole('heading', { name: 'Customer support', exact: true })).toBeVisible();
    await expect(page.getByRole('table', { name: 'Collection documents' }).getByRole('row')).toHaveCount(3);
    await expect(page.locator('html')).toHaveClass(new RegExp(`theme-${theme}`));
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: `/tmp/airabook-collection-detail-${theme}-mobile.png`, animations: 'disabled' });
    await page.getByRole('link', { name: 'Back to collections', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Knowledge Base', exact: true })).toBeVisible();
    expect(state.crashes).toEqual([]);
  });
}

test('knowledge base upload enforces 5 MiB, types, empty files and removal', async ({ page }) => {
  await fixture(page, { signedIn: true, initialRoute: '/v2/enterprise-home/knowledge-base?accountId=team-one' });
  await page.getByRole('button', { name: 'Upload files', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Upload files', exact: true });
  await expect(dialog.getByRole('button', { name: 'Add files', exact: true })).toBeDisabled();
  await dialog.getByLabel('Choose upload files', { exact: true }).setInputFiles([
    { name: 'too-large.pdf', mimeType: 'application/pdf', buffer: Buffer.alloc(5 * 1024 * 1024 + 1) },
    { name: 'not-supported.exe', mimeType: 'application/octet-stream', buffer: Buffer.from('example') },
    { name: 'empty.md', mimeType: 'text/markdown', buffer: Buffer.alloc(0) },
    { name: 'wrong-type.pdf', mimeType: 'image/png', buffer: Buffer.from('example') },
    { name: 'boundary.pdf', mimeType: 'application/pdf', buffer: Buffer.alloc(5 * 1024 * 1024) },
  ]);
  await expect(dialog.getByText('Files must be 5 MiB or smaller.', { exact: true })).toBeVisible();
  await expect(dialog.getByText('Choose a PDF, Word (.docx), or Markdown file.', { exact: true })).toBeVisible();
  await expect(dialog.getByText('This file is empty.', { exact: true })).toBeVisible();
  await expect(dialog.getByText('The file type does not match its extension.', { exact: true })).toBeVisible();
  await dialog.getByLabel('Collection', { exact: true }).selectOption('sample-hr');
  await expect(dialog.getByRole('button', { name: 'Add files', exact: true })).toBeEnabled();
  await dialog.getByRole('button', { name: 'Remove boundary.pdf', exact: true }).click();
  await expect(dialog.getByRole('button', { name: 'Add files', exact: true })).toBeDisabled();
  await dialog.getByLabel('Choose upload files', { exact: true }).setInputFiles({ name: 'boundary.pdf', mimeType: 'application/pdf', buffer: Buffer.alloc(5 * 1024 * 1024) });
  await dialog.getByRole('button', { name: 'Add files', exact: true }).click();
  await expect(dialog.getByRole('status')).toContainText('1 file uploaded');
  await dialog.getByRole('button', { name: 'Done', exact: true }).click();
  const table = page.getByRole('table', { name: 'Knowledge Base documents' });
  await expect(table).toContainText('boundary.pdf');
  await expect(table).not.toContainText('too-large.pdf');
  await expect(table).not.toContainText('wrong-type.pdf');
});

test('knowledge base uploads to the selected collection, retries only failures, and reloads saved documents', async ({ page }) => {
  const state = await fixture(page, { signedIn: true, knowledgeFilePageSize: 5, initialRoute: '/v2/enterprise-home/knowledge-base?accountId=team-one' });
  state.knowledgeFiles.failOnce.add('Support guide.docx');
  await page.getByRole('button', { name: 'Upload files', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Upload files', exact: true });
  await dialog.getByLabel('Collection', { exact: true }).selectOption('sample-support');
  await dialog.getByLabel('Choose upload files', { exact: true }).setInputFiles([
    { name: 'Support notes.md', mimeType: 'text/markdown', buffer: Buffer.from('# Support') },
    { name: 'Support guide.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', buffer: Buffer.from('preview') },
  ]);
  await dialog.getByRole('button', { name: 'Add files', exact: true }).click();
  await expect(dialog.getByRole('alert')).toHaveText('File storage is temporarily unavailable.');
  await expect(dialog.getByRole('status')).toContainText('1 file uploaded');
  await dialog.getByRole('button', { name: 'Retry failed uploads', exact: true }).click();
  await expect(dialog.getByRole('button', { name: 'Add files', exact: true })).toBeDisabled();
  await expect(dialog.getByRole('alert')).toHaveCount(0);
  expect(state.knowledgeFiles.uploads.map(({ name }) => name)).toEqual(['Support notes.md', 'Support guide.docx', 'Support guide.docx']);
  for (const { accountId, groupId, scope, auth } of state.knowledgeFiles.uploads) {
    expect({ accountId, groupId, scope, auth }).toEqual({
      accountId: 'team-one', groupId: 'sample-support', scope: 'library', auth: 'Bearer fixture-token',
    });
  }
  expect(state.knowledgeFiles.uploads[0].bytes.toString()).toBe('# Support');
  await dialog.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(page.getByRole('article', { name: 'Customer support', exact: true })).toContainText('4 documents');
  await expect(page.getByRole('button', { name: 'All (10)', exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Open Customer support', exact: true }).click();
  const table = page.getByRole('table', { name: 'Collection documents' });
  await expect(table.getByRole('row')).toHaveCount(5);
  await expect(table.getByRole('row').filter({ hasText: 'Support notes.md' })).toContainText('Not read');
  await page.getByRole('button', { name: 'Upload files', exact: true }).click();
  await expect(dialog.getByLabel('Collection', { exact: true })).toHaveValue('sample-support');
  await expect(dialog.getByLabel('Collection', { exact: true })).toBeDisabled();
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
  state.knowledgeFiles.reads.length = 0;
  await page.reload();
  await expect(table).toContainText('Support notes.md');
  await expect(table).toContainText('Support guide.docx');
  expect(state.knowledgeFiles.reads.filter(({ fileId }) => !fileId).map(({ query }) => query.get('page'))).toEqual(['0', '1', '2']);
  await page.getByRole('button', { name: 'View details for Support notes.md', exact: true }).click();
  const preview = page.getByRole('dialog', { name: 'Support notes.md' });
  await expect(preview.getByRole('heading', { name: 'Support', exact: true })).toBeVisible();
  await preview.getByRole('button', { name: 'Close preview', exact: true }).click();
  await page.getByRole('link', { name: 'Back to collections', exact: true }).click();
  await expect(page.getByRole('button', { name: 'All (10)', exact: true })).toBeVisible();
  await expect(page.getByText('Unfiled account document.md', { exact: true })).toHaveCount(0);
  await page.getByRole('link', { name: 'Open HR & company policies', exact: true }).click();
  await expect(page.getByRole('table', { name: 'Collection documents' })).not.toContainText('Support notes.md');
  expect(state.crashes).toEqual([]);
});

test('knowledge base upload drops files into a new collection and cancels cleanly', async ({ page }) => {
  await fixture(page, { signedIn: true, initialRoute: '/v2/enterprise-home/knowledge-base?accountId=team-one' });
  await page.getByRole('button', { name: 'New collection', exact: true }).click();
  await page.getByRole('dialog').getByLabel('Collection name').fill('Upload preview');
  await page.getByRole('dialog').getByRole('button', { name: 'Create collection', exact: true }).click();
  await page.getByRole('link', { name: 'Open Upload preview', exact: true }).click();
  const emptyDocuments = page.getByRole('region', { name: 'No documents yet' });
  const addDocuments = emptyDocuments.getByRole('button', { name: 'Add documents', exact: true });
  await addDocuments.click();
  const dialog = page.getByRole('dialog', { name: 'Upload files', exact: true });
  const transfer = await page.evaluateHandle(() => {
    const value = new DataTransfer();
    value.items.add(new File(['# Preview'], 'dropped.md', { type: 'text/markdown' }));
    return value;
  });
  await dialog.getByRole('group', { name: 'File drop zone' }).dispatchEvent('drop', { dataTransfer: transfer });
  await transfer.dispose();
  await expect(dialog.getByText('dropped.md', { exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(addDocuments).toBeFocused();
  await addDocuments.click();
  await expect(dialog.getByRole('list', { name: 'Selected files' })).toHaveCount(0);
  await dialog.getByLabel('Choose upload files', { exact: true }).setInputFiles({ name: 'first.md', mimeType: 'text/markdown', buffer: Buffer.from('# First') });
  await dialog.getByRole('button', { name: 'Add files', exact: true }).click();
  await expect(dialog.getByRole('status')).toContainText('1 file uploaded');
  await dialog.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'No documents yet', exact: true })).toHaveCount(0);
  await expect(page.getByRole('table', { name: 'Collection documents' })).toContainText('first.md');
  await expect(page.getByRole('heading', { name: 'Upload preview', exact: true })).toBeFocused();
});

for (const theme of ['light', 'dark', 'matrix']) {
  test(`knowledge base upload dialog works on mobile in ${theme} theme`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await fixture(page, { signedIn: true, theme, initialRoute: '/v2/enterprise-home/knowledge-base?accountId=team-one&collectionId=sample-hr' });
    await page.getByRole('button', { name: 'Upload files', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Upload files', exact: true });
    await dialog.getByLabel('Choose upload files', { exact: true }).setInputFiles({ name: 'Mobile notes.md', mimeType: 'text/markdown', buffer: Buffer.from('# Mobile') });
    await expect(dialog.getByText('Mobile notes.md', { exact: true })).toBeVisible();
    const bounds = await dialog.boundingBox();
    expect(bounds.x).toBeGreaterThanOrEqual(0);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(390);
    await page.screenshot({ path: `/tmp/airabook-knowledge-upload-${theme}-mobile.png`, animations: 'disabled' });
    await dialog.getByRole('button', { name: 'Add files', exact: true }).click();
    await expect(dialog.getByRole('status')).toContainText('1 file uploaded');
    await dialog.getByRole('button', { name: 'Done', exact: true }).click();
    await expect(page.getByRole('table', { name: 'Collection documents' })).toContainText('Mobile notes.md');
  });
}

test('knowledge base document details show saved PDF, Word and Markdown metadata and restore focus', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1100 });
  const state = await fixture(page, { signedIn: true, initialRoute: '/v2/enterprise-home/knowledge-base?accountId=team-one' });
  for (const [name, collection, excerpt] of [
    ['Employee handbook.pdf', 'HR & company policies', null],
    ['Getting started.docx', 'Product documentation', 'Before you begin'],
    ['API reference.md', 'Product documentation', 'Example response'],
  ]) {
    const trigger = page.getByRole('button', { name: `View details for ${name}`, exact: true });
    await trigger.focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog', { name, exact: true });
    await expect(dialog.getByRole('heading', { name: 'Document information' })).toBeVisible();
    await expect(dialog.locator('dl')).toContainText(collection);
    await expect(dialog.locator('dl')).toContainText('KiB');
    if (excerpt) await expect(dialog.getByRole('region', { name: 'Document preview' })).toContainText(excerpt);
    else await expect(dialog.locator('iframe')).toHaveAttribute('src', /^blob:/);
    if (name.endsWith('.pdf')) await page.screenshot({ path: '/tmp/airabook-document-details-desktop.png', animations: 'disabled' });
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(trigger).toBeFocused();
  }
  expect(state.crashes).toEqual([]);
});

test('knowledge base document details explain processing and failed previews inside a collection', async ({ page }) => {
  await fixture(page, { signedIn: true, initialRoute: '/v2/enterprise-home/knowledge-base?accountId=team-one&collectionId=sample-hr' });
  await page.getByRole('button', { name: 'View details for Leave policy.pdf', exact: true }).click();
  const processing = page.getByRole('dialog', { name: 'Leave policy.pdf', exact: true });
  await expect(processing.locator('dl')).toContainText('HR & company policies');
  await expect(processing.getByText('This document is being prepared for AI search.')).toBeVisible();
  await expect(processing.locator('iframe')).toHaveAttribute('src', /^blob:/);
  await processing.getByRole('button', { name: 'Close preview', exact: true }).click();
  await page.getByRole('button', { name: 'View details for Code of conduct.pdf', exact: true }).click();
  const failed = page.getByRole('dialog', { name: 'Code of conduct.pdf', exact: true });
  await expect(failed.getByText('Preview unavailable', { exact: true })).toBeVisible();
  await expect(failed.getByRole('alert')).toContainText(/no readable text was found/i);
  await failed.getByRole('button', { name: 'Close document details', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'HR & company policies', exact: true })).toBeVisible();
});

test('knowledge base private previews render Markdown without remote content and release PDF object URLs', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript(() => {
    window.previewUrls = { created: [], revoked: [] };
    const create = URL.createObjectURL.bind(URL);
    const revoke = URL.revokeObjectURL.bind(URL);
    URL.createObjectURL = (blob) => { const url = create(blob); window.previewUrls.created.push(url); return url; };
    URL.revokeObjectURL = (url) => { window.previewUrls.revoked.push(url); revoke(url); };
  });
  const state = await fixture(page, { signedIn: true, initialRoute: '/v2/enterprise-home/knowledge-base?accountId=team-one&collectionId=sample-hr' });
  const external = [];
  page.on('request', (request) => { if (request.url().includes('preview-test.invalid')) external.push(request.url()); });
  const add = async (name, mimeType, buffer) => {
    await page.getByRole('button', { name: 'Upload files', exact: true }).click();
    const upload = page.getByRole('dialog', { name: 'Upload files', exact: true });
    await upload.getByLabel('Choose upload files', { exact: true }).setInputFiles({ name, mimeType, buffer });
    await upload.getByRole('button', { name: 'Add files', exact: true }).click();
    await expect(upload.getByRole('status')).toContainText('1 file uploaded');
    await upload.getByRole('button', { name: 'Done', exact: true }).click();
    await page.getByRole('button', { name: `View details for ${name}`, exact: true }).click();
    return page.getByRole('dialog', { name, exact: true });
  };
  const markdown = await add('Local policy.md', 'text/markdown', Buffer.from('# Local policy\n\n**Team notes**\n\n[External](https://preview-test.invalid/link)\n\n![Image](https://preview-test.invalid/image.png)\n\n<script>window.previewInjected=true</script>'));
  const preview = markdown.getByRole('region', { name: 'Document preview' });
  await expect(preview.getByRole('heading', { name: 'Local policy', exact: true })).toBeVisible();
  await expect(preview.locator('strong')).toHaveText('Team notes');
  await expect(preview.locator('img, a, script')).toHaveCount(0);
  expect(await page.evaluate(() => window.previewInjected)).toBeUndefined();
  expect(external).toEqual([]);
  await markdown.getByRole('button', { name: 'Close preview', exact: true }).click();
  const document = await add('Local preview.pdf', 'application/pdf', knowledgePreviewPdf());
  const frame = document.locator('iframe[title="PDF preview: Local preview.pdf"]');
  await expect(frame).toHaveAttribute('src', /^blob:/);
  const url = await frame.getAttribute('src');
  await document.getByRole('button', { name: 'Expand preview', exact: true }).click();
  await expect(frame).toHaveAttribute('src', url);
  await expect.poll(async () => Math.round((await frame.boundingBox()).y + (await frame.boundingBox()).height)).toBe(900);
  expect((await frame.boundingBox()).height).toBeGreaterThan(800);
  await page.screenshot({ path: '/tmp/airabook-pdf-full-height.png', animations: 'disabled' });
  expect(await page.evaluate((value) => window.previewUrls.revoked.includes(value), url)).toBe(false);
  await document.getByRole('button', { name: 'Exit full screen', exact: true }).click();
  await expect(frame).toHaveAttribute('src', url);
  await document.getByRole('button', { name: 'Close preview', exact: true }).click();
  await expect.poll(() => page.evaluate((value) => window.previewUrls.revoked.includes(value), url)).toBe(true);
  const word = await add('Saved Word.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', Buffer.from('mock DOCX'));
  await expect(word.getByRole('region', { name: 'Document preview' })).toContainText('Text extracted from the uploaded Word document.');
  expect(state.knowledgeFiles.reads.filter(({ fileId }) => fileId).every(({ auth }) => auth === 'Bearer fixture-token')).toBe(true);
  expect(state.crashes).toEqual([]);
});

test('knowledge base full screen covers the tab and restores details for stored formats', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const state = await fixture(page, { signedIn: true, initialRoute: '/v2/enterprise-home/knowledge-base?accountId=team-one' });
  for (const name of ['Employee handbook.pdf', 'Getting started.docx', 'API reference.md']) {
    const trigger = page.getByRole('button', { name: `View details for ${name}`, exact: true });
    await trigger.click();
    const dialog = page.getByRole('dialog', { name, exact: true });
    await dialog.getByRole('button', { name: 'Expand preview', exact: true }).click();
    await expect(dialog).toHaveCSS('width', '1440px');
    await expect(dialog).toHaveCSS('height', '900px');
    await expect(dialog.getByRole('heading', { name: 'Document information' })).toBeVisible();
    await expect(dialog.locator('dl')).toContainText(name.endsWith('.pdf') ? 'HR & company policies' : 'Product documentation');
    await expect(dialog.getByRole('button', { name: 'Close preview', exact: true })).toBeVisible();
    await expect(dialog.getByRole('region', { name: 'Document preview' })).toBeVisible();
    await expect(dialog.getByRole('region', { name: 'Document preview' })).toHaveCSS('height', '900px');
    expect((await dialog.getByRole('region', { name: 'Document preview' }).boundingBox()).y).toBeCloseTo(0, 0);
    await page.screenshot({ path: '/tmp/airabook-document-full-screen.png', animations: 'disabled' });
    const bounds = await dialog.boundingBox();
    expect(bounds.x).toBeCloseTo(0, 0);
    expect(bounds.y).toBeCloseTo(0, 0);
    await page.keyboard.press('Escape');
    await expect(dialog.getByRole('heading', { name: 'Document information' })).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Expand preview', exact: true })).toBeFocused();
    await dialog.getByRole('button', { name: 'Expand preview', exact: true }).click();
    await dialog.getByRole('button', { name: 'Close document details', exact: true }).click();
    await expect(trigger).toBeFocused();
    await trigger.click();
    await expect(dialog.getByRole('heading', { name: 'Document information' })).toBeVisible();
    await dialog.getByRole('button', { name: 'Close preview', exact: true }).click();
  }
  expect(state.crashes).toEqual([]);
});

test('knowledge base full screen can retry a private preview', async ({ page }) => {
  const state = await fixture(page, { signedIn: true, initialRoute: '/v2/enterprise-home/knowledge-base?accountId=team-one' });
  state.knowledgeFiles.previewFailures.add('handbook');
  await page.getByRole('button', { name: 'View details for Employee handbook.pdf', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Employee handbook.pdf', exact: true });
  await dialog.getByRole('button', { name: 'Expand preview', exact: true }).click();
  await expect(dialog.getByRole('alert')).toContainText('File preview is temporarily unavailable.');
  await dialog.getByRole('button', { name: 'Retry preview', exact: true }).click();
  await expect(dialog.locator('iframe')).toHaveAttribute('src', /^blob:/);
  await dialog.getByRole('button', { name: 'Exit full screen', exact: true }).click();
  await expect(dialog.getByRole('heading', { name: 'Document information' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Close preview', exact: true }).click();
});

for (const theme of ['light', 'dark', 'matrix']) {
  test(`knowledge base full screen fills the mobile tab in ${theme} theme`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const state = await fixture(page, { signedIn: true, theme, initialRoute: '/v2/enterprise-home/knowledge-base?accountId=team-one&collectionId=sample-support' });
    await page.getByRole('button', { name: 'View details for Customer FAQ.docx', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Customer FAQ.docx', exact: true });
    await dialog.getByRole('button', { name: 'Expand preview', exact: true }).click();
    await expect(dialog).toHaveCSS('width', '390px');
    await expect(dialog).toHaveCSS('height', '844px');
    await expect(dialog.getByRole('heading', { name: 'Document information' })).toBeVisible();
    await expect(dialog.locator('dl')).toContainText('Customer support');
    await expect(dialog.getByRole('button', { name: 'Close preview', exact: true })).toBeVisible();
    expect(await dialog.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
    await page.screenshot({ path: `/tmp/airabook-document-full-screen-${theme}-mobile.png`, animations: 'disabled' });
    await dialog.getByRole('button', { name: 'Exit full screen', exact: true }).click();
    await expect(dialog.getByRole('heading', { name: 'Document information' })).toBeVisible();
    await dialog.getByRole('button', { name: 'Close preview', exact: true }).click();
    expect(state.crashes).toEqual([]);
  });
  test(`knowledge base document details fit mobile in ${theme} theme`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const state = await fixture(page, { signedIn: true, theme, initialRoute: '/v2/enterprise-home/knowledge-base?accountId=team-one&collectionId=sample-support' });
    await page.getByRole('button', { name: 'View details for Customer FAQ.docx', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Customer FAQ.docx', exact: true });
    await expect(dialog.getByRole('region', { name: 'Document preview' })).toContainText('How do I organize documents?');
    const bounds = await dialog.boundingBox();
    expect(bounds.x).toBeGreaterThanOrEqual(0);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(390);
    expect(await dialog.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
    await page.screenshot({ path: `/tmp/airabook-document-details-${theme}-mobile.png`, animations: 'disabled' });
    await dialog.getByRole('button', { name: 'Close preview', exact: true }).click();
    await expect(page.getByRole('button', { name: 'View details for Customer FAQ.docx', exact: true })).toBeFocused();
    expect(state.crashes).toEqual([]);
  });
}

async function fixture(page, { accounts = [personal, enterprise], systemRole = 'USER', initialRoute = '/v2/personal-login', from, signedIn = false, preference, theme, realDashboard = false, withBooks = false, realAdminUsers = false, users = [], usersStatus = 200, usersBody, failMe = false, meGate, onboardingRequests = [], receivedInvitations = [], receivedStatus = 200, notificationPreview, knowledgeFilePageSize } = {}) {
  const state = { receivedInvitations, receivedStatus, onboardingRequests, accounts, systemRole, failMe, meGate, membersByAccount: {}, invitationsByAccount: {}, invitationRequests: [], calls: [], crashes: [], users, usersStatus, usersBody, userAuthorization: [], apiKeyRequests: [] };
  state.collectionDeletionJobs = new Map();
  state.collectionDeletionRequests = [];
  page.on('pageerror', (error) => state.crashes.push(error.message));
  await page.addInitScript(({ initialRoute, from, signedIn, preference, theme, withBooks }) => {
    window.workspaceFixture = { initialRoute, from, signedIn, withBooks };
    if (preference) localStorage.setItem('airabook:selected-workspace:fixture-user', preference);
    if (theme) localStorage.setItem('airabook-theme', theme);
  }, { initialRoute, from, signedIn, preference, theme, withBooks });
  await page.route('**/src/context/AuthContext.jsx*', (route) => route.fulfill({ contentType: 'text/javascript', body: `
    import React from '/node_modules/.vite/deps/react.js';
    const { createContext, useContext, useState, useEffect } = React;
    const Context = createContext(null);
    const identity = {uid: 'fixture-user', displayName: 'Saroj', email: 'saroj@example.test', emailVerified: true};
    export const AuthProvider = ({children}) => {
      const [user, setUser] = useState(() => window.workspaceFixture?.signedIn || sessionStorage.getItem('fixture-session') ? identity : null);
      useEffect(() => { window.fixtureSwitchUser = (uid) => setUser({...identity, uid}); return () => { delete window.fixtureSwitchUser; }; }, []);
      const signIn = async () => {sessionStorage.setItem('fixture-session', 'yes'); setUser(identity); return {user: identity};};
      return React.createElement(Context.Provider, {value: {user, appUser: {displayName:'Saroj', accessibleBookIds: window.workspaceFixture?.withBooks ? [{bookId: 'fixture-book', title: 'Fixture Book'}] : []}, billing: {}, loading:false,
        login: signIn, signup: signIn, signInWithGoogle: signIn, resendVerificationEmail:async()=>{},
        logout:async()=>{if(window.workspaceFixture.failLogout) throw new Error('Sign out unavailable'); sessionStorage.removeItem('fixture-session'); setUser(null);}}}, children);
    };
    export const useAuth = () => useContext(Context);
  ` }));
  await page.route('**/src/lib/firebase.js*', (route) => route.fulfill({ contentType: 'text/javascript', body: `
    export const auth = {currentUser: {getIdToken: async () => 'fixture-token'}};
    export const functions = {}; export const firestore = {}; export const storage = {};
  ` }));
  // Unrelated page bodies are stubs; production auth pages, chooser, route guards,
  // all three shells, Enterprise home/team, hub, and approval queue remain real.
  await page.route(/\/src\/pages\/(Home|AiraHome|Dashboard|Books|Movies|Notifications|Media|Notes|CreateBook|BabyJournalPreview|Donate|DonateSuccess|BookDetail|AlbumDetail|NoteDetail|ErrorPage|ProfileSettings)\.jsx/, (route) => {
    const name = new URL(route.request().url()).pathname.split('/').pop().replace('.jsx', '');
    if (realDashboard && name === 'Dashboard') return route.continue();
    return route.fulfill({ contentType: 'text/javascript', body: `import React from '/node_modules/.vite/deps/react.js'; export default () => React.createElement('h1', null, '${name} page');` });
  });
  if (!realAdminUsers) await page.route('**/src/pages/admin/AdminDashboard.jsx*', (route) => route.fulfill({ contentType: 'text/javascript', body: `import React from '/node_modules/.vite/deps/react.js'; export default () => React.createElement('h1', null, 'Users and resources');` }));
  await page.route('**/api/v1/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    state.calls.push(path);
    const reply = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    const collectionDeletionPath = path.match(/^\/api\/v1\/accounts\/([^/]+)\/knowledge-groups\/([^/]+)(\/deletion)?$/);
    if (collectionDeletionPath && (collectionDeletionPath[3] || route.request().method() === 'DELETE')) {
      const [, accountId, groupId, statusPath] = collectionDeletionPath;
      const key = `${accountId}:${groupId}`;
      const existing = state.collectionDeletionJobs.get(key);
      const files = state.knowledgeFiles.files(accountId);
      if (statusPath) {
        if (!existing) return reply({ message: 'No knowledge group deletion was found for this group' }, 404);
        if (existing.status === 'COMPLETED') {
          state.knowledgeGroups[accountId] = state.knowledgeGroups[accountId].filter(({ id }) => id !== groupId);
          for (let index = files.length - 1; index >= 0; index--) {
            if (files[index].record.groupId === groupId) files.splice(index, 1);
          }
        }
        return reply(existing);
      }
      state.collectionDeletionRequests.push({ accountId, groupId, authorization: route.request().headers().authorization });
      if (!['OWNER', 'ADMIN'].includes(state.accounts.find(({ id }) => id === accountId)?.role)) {
        return reply({ message: 'Collection deletion is forbidden.' }, 403);
      }
      if (existing && existing.status !== 'FAILED') return reply(existing, 202);
      const job = {
        jobId: existing?.jobId || `deletion-${groupId}`, groupId, status: 'QUEUED',
        totalItems: files.filter(({ record }) => record.groupId === groupId).length, deletedItems: 0, progress: 0,
      };
      state.collectionDeletionJobs.set(key, job);
      return reply(job, 202);
    }
    if (/\/accounts\/[^/]+\/knowledge-groups(?:\/[^/]+)?$/.test(path)) {
      const request = route.request();
      const method = request.method();
      state.knowledgeRequests = [...(state.knowledgeRequests || []), { method, authorization: request.headers().authorization, url: request.url(), body: request.postData() }];
      await state.knowledgeGate;
      if (state.knowledgeStatus) return reply({ message: 'Collections unavailable' }, state.knowledgeStatus);
      const changes = ['POST', 'PATCH'].includes(method) ? request.postDataJSON() : null;
      if (typeof changes?.description === 'string' && !changes.description.trim()) {
        return reply({ message: 'Group description must not contain only whitespace' }, 400);
      }
      const account = path.split('/')[4];
      state.knowledgeGroups ||= {};
      state.knowledgeGroups[account] ||= knowledgeCollections.map((item) => ({ ...item, accountId: account }));
      if (method === 'PATCH') {
        await state.updateGroupGate;
        if (state.updateGroupStatus) return reply({ message: 'Unable to update collection' }, state.updateGroupStatus);
        const group = state.knowledgeGroups[account].find((item) => item.id === path.split('/').at(-1));
        if (!group) return reply({ message: 'Collection not found' }, 404);
        Object.assign(group, changes, { modifiedAt: new Date().toISOString() });
        return reply(group);
      }
      if (method === 'POST') {
        await state.createGroupGate;
        if (state.createGroupStatus) return reply({ message: 'Unable to create collection' }, state.createGroupStatus);
        const created = { ...changes, id: `saved-${Date.now()}`, accountId: account, createdAt: new Date().toISOString() };
        state.knowledgeGroups[account].unshift(created);
        return reply(created, 201);
      }
      const page = Number(new URL(route.request().url()).searchParams.get('page'));
      const size = state.knowledgePageSize || 100;
      const items = state.knowledgeGroups[account];
      return reply({ items: items.slice((page - 1) * size, page * size), page: { number: page, size, totalItems: items.length, totalPages: Math.ceil(items.length / size) } });
    }
    if (path === '/api/v1/apiKey') {
      state.apiKeyRequests = [...(state.apiKeyRequests || []), { accountId: new URL(route.request().url()).searchParams.get('accountId'), authorization: route.request().headers().authorization, method: route.request().method() }];
      return reply(state.apiKeyBody || { status: true, data: { accountId: new URL(route.request().url()).searchParams.get('accountId'), apiKey: `fixture-key-${new URL(route.request().url()).searchParams.get('accountId')}`, defaultDomain: 'https://example.test' } }, state.apiKeyStatus || 200);
    }
    if (path === '/api/v1/users') {
      state.userAuthorization.push(route.request().headers().authorization);
      return reply(state.usersBody ?? { status: true, data: state.users }, state.usersStatus);
    }
    if (path === '/api/v1/me') {
      await state.meGate;
      return state.failMe ? reply({ message: 'Workspace service unavailable' }, 503)
        : reply({ user: { id: 'owner', systemRole: state.systemRole }, accounts: state.accounts });
    }
    if (path === '/api/v1/enterpriseOnboardingRequest' && route.request().method() === 'POST') {
      state.submittedRequest = route.request().postDataJSON();
      const submitted = { ...state.submittedRequest, id: 'submitted-request', status: 'SUBMITTED' };
      state.onboardingRequests = [submitted, ...state.onboardingRequests];
      return reply(submitted, 201);
    }
    if (path.endsWith('/members')) {
      await state.memberGate;
      if (state.memberStatus && state.memberStatus !== 200) return reply({ message: 'Team data unavailable' }, state.memberStatus);
      return reply(state.membersByAccount[path.split('/')[5]] || [{ userId: 'owner', displayName: 'Saroj', email: 'saroj@example.test', role: 'OWNER', status: 'ACTIVE' }]);
    }
    if (path === '/api/v1/enterprise/invitations') {
      await state.receivedGate;
      return state.receivedStatus === 200 ? reply(state.receivedInvitations)
        : reply({ message: 'Unable to load received invitations' }, state.receivedStatus);
    }
    if (/\/enterprise\/invitations\/[^/]+\/(accept|decline)$/.test(path)) {
      await state.responseGate;
      if (state.responseStatus) return reply({ message: 'Invitation could not be updated' }, state.responseStatus);
      state.receivedInvitations = state.receivedInvitations.filter((item) => item.invitationId !== path.split('/').at(-2));
      if (path.endsWith('/accept')) state.accounts = [...state.accounts, enterprise];
      return reply({});
    }
    if (path.endsWith('/invitations')) {
      const status = new URL(route.request().url()).searchParams.get('status');
      state.invitationRequests.push({ accountId: path.split('/')[5], status });
      return reply((state.invitationsByAccount[path.split('/')[5]] || []).filter((item) => item.status === status));
    }
    if (path.includes('enterpriseOnboardingRequest')) return reply({ items: state.onboardingRequests, page: { number: 0, size: 20, totalItems: 0, totalPages: 0 } });
    return reply({ message: `Unhandled endpoint: ${path}` }, 500);
  });
  state.knowledgeFiles = knowledgeFilesFixture();
  state.knowledgeFiles.pageSize = knowledgeFilePageSize;
  await page.route(/\/api\/v1\/accounts\/[^/]+\/(?:upload|files(?:\/[^/?]+(?:\/content|\/vectorize(?:\/retry)?)?)?)(?:\?.*)?$/, (route) => state.knowledgeFiles.route(route));
  if (notificationPreview) await page.route('**/src/services/collabApi.js*', (route) => route.fulfill({
    contentType: 'text/javascript',
    body: `export const collabApi = {listNotifications: async () => (${JSON.stringify(notificationPreview)})}; export const getCallableErrorMessage = () => 'Notification error';`,
  }));
  await page.goto('/e2e/fixtures/workspaceSelection.html');
  return state;
}

async function login(page, method = 'email') {
  if (method === 'google') await page.getByRole('button', { name: 'Sign in with Google' }).click();
  else {
    await page.getByLabel('Email address').fill('saroj@example.test');
    await page.getByLabel('Password', { exact: true }).fill('test-only-password');
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  }
}

test('application user directory uses backend role and bearer token without Firebase admin claims', async ({ page }) => {
  const state = await fixture(page, { signedIn: true, systemRole: 'SYSTEM_ADMIN', initialRoute: '/admin', realAdminUsers: true,
    users: [
      { id: 'postgres-admin', firebaseUid: 'admin-firebase', displayName: 'Synced Admin', email: 'admin@example.test', systemRole: 'SYSTEM_ADMIN', status: 'ACTIVE', emailVerified: true },
      { id: 'postgres-user', firstName: 'Legacy', lastName: 'User', email: 'legacy@example.test', systemRole: 'USER', status: 'INACTIVE', emailVerified: false },
    ],
  });
  await expect(page.getByRole('heading', { name: 'Application users' })).toBeVisible();
  await expect(page.getByRole('row', { name: /Synced Admin/ })).toContainText('System Admin');
  await expect(page.getByRole('row', { name: /Synced Admin/ })).toContainText('Verified');
  await expect(page.getByRole('row', { name: /Legacy User/ })).toContainText('INACTIVE');
  await expect(page.getByRole('row', { name: /Legacy User/ })).toContainText('Not verified');
  await expect(page.getByRole('columnheader', { name: 'Plan', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Sync Storage' })).toHaveCount(0);
  await expect(page.getByRole('navigation', { name: 'Platform administration' })).toBeVisible();
  expect(state.userAuthorization).toEqual(['Bearer fixture-token']);
  state.users = [{ id: 'postgres-new', email: 'new@example.test', systemRole: 'USER', status: 'ACTIVE', emailVerified: false }];
  await page.getByRole('button', { name: 'Refresh List' }).click();
  await expect(page.getByRole('row', { name: /new@example.test/ })).toBeVisible();
  await expect(page.getByText('Synced Admin', { exact: true })).toHaveCount(0);
  expect(state.crashes).toEqual([]);
  await page.screenshot({ path: '/tmp/airabook-postgres-users.png' });
});

for (const [status, message] of [[403, 'Your account does not have permission'], [401, 'Your session has expired'], [503, 'Unable to load users']]) {
  test(`application user directory handles HTTP ${status} and retry without false empty state`, async ({ page }) => {
    const state = await fixture(page, { signedIn: true, systemRole: 'SYSTEM_ADMIN', initialRoute: '/admin', realAdminUsers: true, usersStatus: status });
    await expect(page.locator('table').getByRole('alert')).toContainText(message);
    await expect(page.getByText('No users found.', { exact: true })).toHaveCount(0);
    state.usersStatus = 200;
    state.users = [{ id: 'recovered', displayName: 'Recovered User', systemRole: 'USER', status: 'ACTIVE', emailVerified: true }];
    await page.getByRole('button', { name: 'Retry', exact: true }).click();
    await expect(page.getByText('Recovered User', { exact: true })).toBeVisible();
    expect(state.crashes).toEqual([]);
  });
}

for (const usersBody of [{ status: false, message: 'Unavailable' }, { status: true, data: null }]) {
  test(`application user directory rejects invalid wrapper ${JSON.stringify(usersBody)}`, async ({ page }) => {
    await fixture(page, { signedIn: true, systemRole: 'SYSTEM_ADMIN', initialRoute: '/admin', realAdminUsers: true, usersBody });
    await expect(page.locator('table').getByRole('alert')).toContainText('Unable to load users');
    await expect(page.getByText('No users found.', { exact: true })).toHaveCount(0);
  });
}

test('application user directory distinguishes genuine empty database', async ({ page }) => {
  await fixture(page, { signedIn: true, systemRole: 'SYSTEM_ADMIN', initialRoute: '/admin', realAdminUsers: true });
  await expect(page.getByText('No users found.', { exact: true })).toBeVisible();
  await expect(page.locator('table').getByRole('alert')).toHaveCount(0);
});

test('application user directory is not requested by an Enterprise ADMIN', async ({ page }) => {
  const state = await fixture(page, { signedIn: true, accounts: [personal, { ...enterprise, role: 'ADMIN' }], initialRoute: '/admin', realAdminUsers: true });
  await expect(page.getByRole('heading', { name: 'Choose a workspace' })).toBeVisible();
  expect(state.calls).not.toContain('/api/v1/users');
});

for (const path of ['/admin', '/admin/usage', '/admin/enterprise-approvals']) {
  test(`${path} refuses signed-out visitors and people who are not System Admins`, async ({ page }) => {
    await fixture(page, { initialRoute: path });
    await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible();
    await expect(page.getByTestId('admin-shell')).toHaveCount(0);
    const member = await page.context().newPage();
    await fixture(member, { signedIn: true, initialRoute: path });
    await expect(member.getByRole('heading', { name: 'Choose a workspace' })).toBeVisible();
    await expect(member.getByTestId('admin-shell')).toHaveCount(0);
  });
}

test('application user directory fits a phone and names people without a profile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await fixture(page, { signedIn: true, systemRole: 'SYSTEM_ADMIN', initialRoute: '/admin', realAdminUsers: true, users: [
    { id: 'one', email: 'a.person.with.a.rather.long.address@example.test', systemRole: 'USER', status: 'ACTIVE', emailVerified: true },
    { id: 'two' },
  ] });
  await expect(page.getByRole('row', { name: /a\.person/ })).toContainText('User');
  await expect(page.getByRole('row', { name: /Unnamed user/ })).toContainText('No email recorded');
  await expect(page.getByRole('row', { name: /Unnamed user/ })).toContainText('Unknown');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
});

test('general login entry has no Enterprise selector and preserves the return route', async ({ page }) => {
  const state = await fixture(page, { initialRoute: '/v2/login', accounts: [personal], from: { pathname: '/books', search: '?sort=recent' } });
  await expect(page.getByRole('heading', { name: 'Welcome Back', exact: true })).toBeVisible();
  await expect(page.getByRole('navigation').getByRole('link', { name: 'Signup', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sign in with Google' })).toBeVisible();
  await expect(page.getByText('Plans & Credits', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible();
  await expect(page.getByText(/Enterprise/)).toHaveCount(0);
  await expect(page.getByText('Account selection', { exact: true })).toHaveCount(0);
  await page.screenshot({ path: '/tmp/airabook-restored-login.png' });
  await login(page);
  await expect(page).toHaveURL(/\/books\?sort=recent$/);
  expect(state.crashes).toEqual([]);
});

test('signup uses the common account flow and preserves the return route when switching to login', async ({ page }) => {
  await fixture(page, { initialRoute: '/v2/personal-signup', accounts: [personal], from: { pathname: '/books', hash: '#saved' } });
  await expect(page.getByRole('heading', { name: 'Join the Family' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Create Account', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sign up with Google' })).toBeVisible();
  await expect(page.getByLabel('Your name', { exact: true })).toBeVisible();
  await page.screenshot({ path: '/tmp/airabook-restored-signup.png' });
  await expect(page.getByText(/Enterprise/)).toHaveCount(0);
  await page.getByRole('link', { name: 'Sign in', exact: true }).click();
  await login(page);
  await expect(page).toHaveURL(/\/books#saved$/);
});

for (const initialRoute of ['/signup', '/v2/personal-signup']) {
  test(`${initialRoute} restored signup submits through the common workspace flow`, async ({ page }) => {
    const state = await fixture(page, { initialRoute });
    await page.getByLabel('Your name', { exact: true }).fill('Saroj');
    await page.getByLabel('Email address').fill('saroj@example.test');
    await page.getByLabel('Password', { exact: true }).fill('test-only-password');
    await page.getByRole('button', { name: 'Create Account', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Choose a workspace' })).toBeVisible();
    expect(state.crashes).toEqual([]);
  });
}

test('restored public header preserves the return route across signup and login', async ({ page }) => {
  await fixture(page, { accounts: [personal], from: { pathname: '/books', search: '?sort=recent' } });
  await page.getByRole('navigation').getByRole('link', { name: 'Signup', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Join the Family' })).toBeVisible();
  await page.getByRole('navigation').getByRole('link', { name: 'Login', exact: true }).click();
  await login(page);
  await expect(page).toHaveURL(/\/books\?sort=recent$/);
});

test('restored auth cards fit mobile and the public menu links remain usable', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const state = await fixture(page, { accounts: [personal], from: { pathname: '/books', hash: '#saved' } });
  await expect(page.getByRole('heading', { name: 'Welcome Back' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: '/tmp/airabook-restored-login-mobile.png', fullPage: true });
  await page.getByRole('button', { name: 'Open navigation menu' }).click();
  await page.getByRole('navigation').getByRole('link', { name: 'Signup', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Join the Family' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: '/tmp/airabook-restored-signup-mobile.png', fullPage: true });
  await page.getByRole('link', { name: 'Sign in', exact: true }).click();
  await login(page);
  await expect(page).toHaveURL(/\/books#saved$/);
  expect(state.crashes).toEqual([]);
});

test('Enterprise request submission uses only canonical request APIs and does not create a workspace', async ({ page }) => {
  const state = await fixture(page, { signedIn: true, accounts: [personal], initialRoute: '/v2/workspaces' });
  // Prime an empty request cache before submitting, then verify it is refreshed.
  await expect(page.getByText('You have not submitted an Enterprise registration request.')).toBeVisible();
  await page.getByRole('link', { name: 'Request workspace', exact: true }).click();
  await expect(page.getByLabel('Enterprise name', { exact: true })).toHaveCSS('border-radius', '7px');
  await expect(page.getByRole('button', { name: 'Submit for System Administrator approval' })).toHaveCSS('border-radius', '7px');
  await page.getByLabel('Enterprise name', { exact: true }).fill('Example Business');
  await page.getByLabel('Requested workspace URL', { exact: true }).fill('example-business');
  await page.getByLabel('Enterprise website', { exact: true }).fill('https://example.test');
  await page.getByLabel('Country', { exact: true }).selectOption('Nepal');
  await page.getByLabel('Contact person', { exact: true }).fill('Test Contact');
  await page.getByLabel('Phone number', { exact: true }).fill('+9779800000000');
  await page.getByLabel('Contact email', { exact: true }).fill('contact@example.test');
  await page.getByLabel('How will your organization use Airabook?', { exact: true })
    .fill('We plan to collaborate on educational storybooks.');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Submit for System Administrator approval' }).click();
  await expect(page.getByRole('heading', { name: 'Your Enterprise request was submitted' })).toBeVisible();
  expect(state.submittedRequest).toMatchObject({ proposedAccountName: 'Example Business', requestedSlug: 'example-business' });
  expect(state.submittedRequest).not.toHaveProperty('status');
  expect(state.calls).toContain('/api/v1/enterpriseOnboardingRequest');
  expect(state.calls).toContain('/api/v1/enterpriseOnboardingRequest/mine');
  expect(state.calls).not.toContain('/api/v1/enterprise/accounts');
  expect(state.calls).not.toContain('/api/v1/enterprise/requests/mine');
  expect(state.accounts).toEqual([personal]);
  await page.getByRole('button', { name: 'Open workspace hub' }).click();
  await expect(page.locator('article').getByText('Example Business', { exact: true })).toBeVisible();
  await expect(page.getByText('You have not submitted an Enterprise registration request.')).toHaveCount(0);
  expect(state.crashes).toEqual([]);
});

test('obsolete Enterprise login URL opens general login and uses the workspace chooser', async ({ page }) => {
  const state = await fixture(page, { initialRoute: '/v2/enterprise-login' });
  await expect(page.getByRole('heading', { name: 'Welcome Back' })).toBeVisible();
  await expect(page.getByLabel('Workspace URL', { exact: true })).toHaveCount(0);
  await login(page);
  await expect(page.getByRole('heading', { name: 'Choose a workspace' })).toBeVisible();
  expect(state.calls).not.toContain('/api/v1/enterprise/auth/login');
  expect(state.crashes).toEqual([]);
});

test('Personal-only login skips chooser and enters Personal shell', async ({ page }) => {
  const state = await fixture(page, { accounts: [personal] });
  await login(page);
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole('link', { name: 'Airabook Personal home' })).toBeVisible();
  await expect(page.getByTestId('workspace-chooser')).toHaveCount(0);
  await expect(page.getByTestId('admin-shell')).toHaveCount(0);
  expect(state.crashes).toEqual([]);
});

test('saved preference and return route cannot bypass login chooser', async ({ page }) => {
  const state = await fixture(page, { preference: enterprise.id, from: { pathname: '/dashboard' } });
  await login(page);
  await expect(page.getByRole('heading', { name: 'Choose a workspace' })).toBeVisible();
  await expect(page.locator('aside')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Airabook Team' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Personal account' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Admin dashboard' })).toHaveCount(0);
  await page.screenshot({ path: '/tmp/airabook-workspace-chooser.png' });
  expect(state.crashes).toEqual([]);
});

test('workspace chooser follows and keeps the saved dark application theme', async ({ page }) => {
  const state = await fixture(page, { signedIn: true, theme: 'dark', initialRoute: '/v2/chooseWorkspace' });
  await expect(page.getByRole('button', { name: 'Airabook Team', exact: true })).toBeVisible();
  await expect(page.locator('html')).toHaveClass(/theme-dark/);
  await expect(page.getByTestId('workspace-chooser')).not.toHaveCSS('background-color', 'rgb(255, 255, 255)');
  expect(await page.evaluate(() => localStorage.getItem('airabook-theme'))).toBe('dark');
  await page.getByRole('button', { name: 'Airabook Team', exact: true }).click();
  await expect(page).toHaveURL(/\/v2\/enterprise-home\?accountId=team-one$/);
  await expect(page.locator('html')).toHaveClass(/theme-dark/);
  expect(await page.evaluate(() => localStorage.getItem('airabook-theme'))).toBe('dark');
  expect(state.crashes).toEqual([]);
});

test('System Admin gets three destinations and a separate Admin sidebar', async ({ page }) => {
  const state = await fixture(page, { systemRole: 'SYSTEM_ADMIN' });
  await login(page, 'google');
  await expect(page.getByRole('button', { name: 'Admin dashboard' })).toBeVisible();
  await expect(page.getByLabel('Available destinations').getByRole('button')).toHaveCount(3);
  await page.getByRole('button', { name: 'Admin dashboard' }).click();
  await expect(page).toHaveURL(/\/admin\/enterprise-approvals$/);
  await expect(page.getByTestId('admin-shell')).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Platform administration' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Books', exact: true })).toHaveCount(0);
  await openProfileWorkspaces(page);
  await page.getByRole('menuitemradio', { name: 'Personal account' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole('link', { name: 'Airabook Personal home' })).toBeVisible();
  await expect(page.getByTestId('admin-shell')).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Enterprise requests', exact: true })).toHaveCount(0);
  expect(state.crashes).toEqual([]);
});

test('Personal-only System Admin still chooses Personal or Admin', async ({ page }) => {
  await fixture(page, { accounts: [personal], systemRole: 'SYSTEM_ADMIN' });
  await login(page);
  await expect(page.getByLabel('Available destinations').getByRole('button')).toHaveCount(2);
});

test('Admin sidebar collapse persists through refresh and workspace switching', async ({ page }) => {
  const state = await fixture(page, { signedIn: true, systemRole: 'SYSTEM_ADMIN', initialRoute: '/admin' });
  const navigation = page.getByRole('navigation', { name: 'Platform administration' });
  await expect(navigation.getByRole('link', { name: 'Users & resources', exact: true })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('link', { name: 'Airabook Admin home' }).getByAltText('Airabook logo')).toBeVisible();
  await page.getByRole('button', { name: 'Collapse sidebar', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Expand sidebar', exact: true })).toBeVisible();
  await navigation.getByRole('link', { name: 'Enterprise requests', exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/enterprise-approvals$/);
  await expect(navigation.getByRole('link', { name: 'Enterprise requests', exact: true })).toHaveAttribute('aria-current', 'page');
  await expect(navigation.getByRole('link', { name: 'Users & resources', exact: true })).not.toHaveAttribute('aria-current', 'page');
  await page.reload();
  await expect(page.getByRole('button', { name: 'Expand sidebar', exact: true })).toBeVisible();
  await openProfileWorkspaces(page);
  await page.getByRole('menuitemradio', { name: 'Personal account', exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole('button', { name: 'Expand sidebar', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Enterprise requests', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Expand sidebar', exact: true }).click();
  await expect(page.getByRole('link', { name: 'Airabook Personal home' })).toBeVisible();
  expect(state.crashes).toEqual([]);
});

test('Admin mobile drawer closes after navigation and can be reopened and dismissed', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const state = await fixture(page, { signedIn: true, systemRole: 'SYSTEM_ADMIN', initialRoute: '/admin' });
  const navigation = page.getByRole('navigation', { name: 'Platform administration' });
  await expect(navigation).toHaveCount(0);
  await page.getByRole('button', { name: 'Open admin navigation' }).click();
  await expect(navigation).toBeVisible();
  await navigation.getByRole('link', { name: 'Enterprise requests', exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/enterprise-approvals$/);
  await expect(navigation).toHaveCount(0);
  await page.getByRole('button', { name: 'Open admin navigation' }).click();
  await expect(navigation).toBeVisible();
  await page.getByRole('button', { name: 'Close admin navigation' }).click({ position: { x: 380, y: 400 } });
  await expect(navigation).toHaveCount(0);
  expect(state.crashes).toEqual([]);
});

test('phone sidebar opens below the header with every item and large touch targets', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const state = await fixture(page, { signedIn: true, initialRoute: '/v2/enterprise-home?accountId=team-one' });
  const navigation = page.getByRole('navigation', { name: 'Enterprise navigation' });
  const menuButton = page.getByRole('button', { name: 'Open enterprise navigation' });
  await expect(menuButton).toHaveAttribute('aria-expanded', 'false');
  await menuButton.click();
  await expect(menuButton).toHaveAttribute('aria-expanded', 'true');
  for (const name of ['Dashboard', 'Books', 'Asset Registry', 'My files', 'Knowledge Base', 'Administration', 'Invitations & requests', 'Upgrade']) {
    const box = await navigation.getByRole('link', { name, exact: true }).boundingBox();
    expect(box.height, name).toBeGreaterThanOrEqual(44);
    expect(box.y, name).toBeGreaterThanOrEqual(49);
  }
  expect((await navigation.getByRole('button', { name: 'Usage' }).boundingBox()).height).toBeGreaterThanOrEqual(44);
  await expect(page.getByRole('button', { name: 'Open profile menu' })).toHaveCount(1);
  await menuButton.click();
  await expect(navigation).toHaveCount(0);
  expect(state.crashes).toEqual([]);
});

test('the sidebar is resized with the mouse and the keyboard, closes to icons and remembers its width', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const state = await fixture(page, { signedIn: true, initialRoute: '/books' });
  const sidebar = page.locator('aside');
  const edge = page.getByRole('separator', { name: 'Resize sidebar' });
  const width = async () => Math.round((await sidebar.boundingBox()).width);
  const drag = async (to) => {
    const from = await width();
    await page.mouse.move(from, 450);
    await page.mouse.down();
    await page.mouse.move((from + to) / 2, 450);
    await page.mouse.move(to, 450);
    await page.mouse.up();
  };
  const rowHeight = async () => (await sidebar.getByRole('link', { name: 'Books', exact: true }).boundingBox()).height;
  // Until someone drags it, the menu follows the window. What is in it keeps its size.
  await expect.poll(width).toBe(244);
  await page.setViewportSize({ width: 1920, height: 900 });
  await expect.poll(width).toBe(298);
  expect(await rowHeight()).toBe(31);
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect.poll(width).toBe(244);
  await drag(325);
  await expect.poll(width).toBe(325);
  expect(await rowHeight()).toBe(31);
  await drag(700);
  await expect.poll(width).toBe(340);
  await drag(195);
  await expect.poll(width).toBe(220);
  expect(await page.evaluate(() => localStorage.getItem('airabook-sidebar-width'))).toBe('220');

  // Far enough to the left it closes to icons, and it opens again at the width it had.
  await drag(300);
  await expect.poll(width).toBe(300);
  await drag(90);
  await expect.poll(width).toBe(60);
  await page.getByRole('button', { name: 'Expand sidebar', exact: true }).click();
  await expect.poll(width).toBe(300);
  await drag(90);
  await expect.poll(width).toBe(60);
  await drag(260);
  await expect.poll(width).toBe(260);
  await expect(page.getByRole('button', { name: 'Collapse sidebar', exact: true })).toBeVisible();

  await edge.dblclick();
  await expect.poll(width).toBe(244);
  expect(await page.evaluate(() => localStorage.getItem('airabook-sidebar-width'))).toBeNull();
  await edge.focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect.poll(width).toBe(292);
  await page.keyboard.press('Home');
  await expect.poll(width).toBe(220);
  await page.keyboard.press('ArrowLeft');
  await expect.poll(width).toBe(60);
  await page.keyboard.press('ArrowRight');
  await expect.poll(width).toBe(220);
  await page.keyboard.press('End');
  await expect.poll(width).toBe(340);

  // A small window leaves the room to the page, and a phone has no edge to drag.
  await page.setViewportSize({ width: 1024, height: 768 });
  await expect.poll(width).toBe(266);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(edge).toBeHidden();
  expect(state.crashes).toEqual([]);
});

test('the collapse button sits beside the logo, and the account menu names the workspace', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const state = await fixture(page, { signedIn: true, initialRoute: '/books?accountId=team-one' });
  const sidebar = page.locator('aside');
  const logo = sidebar.getByRole('link', { name: 'Airabook Enterprise home' });
  const search = sidebar.getByRole('button', { name: 'Search', exact: true });
  const toggle = (name) => sidebar.getByRole('button', { name: `${name} sidebar`, exact: true });
  const middle = ({ y, height }) => y + height / 2;
  const expectOpen = async () => {
    const [logoBox, box, searchBox] = [await logo.boundingBox(), await toggle('Collapse').boundingBox(), await search.boundingBox()];
    expect(Math.abs(middle(box) - middle(logoBox))).toBeLessThan(1);
    expect(box.x).toBeGreaterThanOrEqual(logoBox.x + logoBox.width);
    expect(box.x + box.width).toBeCloseTo(searchBox.x + searchBox.width, 0);
    expect(searchBox.y).toBe(56);
  };
  await expect(logo).toHaveText('AAirabook');
  await expectOpen();
  await sidebar.getByTestId('sidebar-resize').focus();
  await page.keyboard.press('Home');
  await expect(sidebar).toHaveCSS('width', '220px');
  await expectOpen();

  // Closed: the logo, the same button, then Search. The keyboard stays on the button.
  await toggle('Collapse').press('Enter');
  await expect(sidebar).toHaveCSS('width', '60px');
  await expect(toggle('Expand')).toBeFocused();
  const [logoBox, box, searchBox] = [await logo.boundingBox(), await toggle('Expand').boundingBox(), await search.boundingBox()];
  expect(box.y).toBeGreaterThanOrEqual(logoBox.y + logoBox.height);
  expect(searchBox.y).toBeGreaterThanOrEqual(box.y + box.height);
  await page.keyboard.press('Enter');
  await expect(toggle('Collapse')).toBeFocused();

  // The sidebar no longer names the workspace, the account menu does.
  await expectActiveWorkspace(page, 'Airabook Team');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Open enterprise navigation' }).click();
  await expect(page.getByRole('link', { name: 'Airabook Enterprise home' }).filter({ visible: true })).toHaveText('AAirabook');
  await expect(page.getByRole('button', { name: 'Collapse sidebar' })).toHaveCount(0);
  expect(state.crashes).toEqual([]);
});

test('desktop frame sizes, theme menu and the account row of a collapsed sidebar', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const state = await fixture(page, { signedIn: true, initialRoute: '/books' });
  const sidebar = page.locator('aside');
  await expect(sidebar).toHaveCSS('width', '244px');
  await expect(page.getByTestId('header-page-name')).toHaveText('Books');
  expect((await page.locator('header').filter({ visible: true }).boundingBox()).height).toBe(49);
  const books = sidebar.getByRole('link', { name: 'Books', exact: true });
  await expect(books).toHaveCSS('height', '31px');
  await expect(books).toHaveAttribute('aria-current', 'page');

  await page.getByRole('button', { name: 'Light mode', exact: true }).click();
  const themes = page.getByRole('menuitemradio');
  await expect(themes).toHaveText(['Light', 'Dark', 'Matrix']);
  await expect(page.getByRole('menu')).toHaveCSS('width', '172px');
  await expect(themes.first()).toHaveAttribute('aria-checked', 'true');
  await themes.nth(1).click();
  await expect(page.locator('html')).toHaveClass(/theme-dark/);
  await expect(page.getByRole('button', { name: 'Dark mode', exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Collapse sidebar', exact: true }).click();
  await expect(sidebar).toHaveCSS('width', '60px');
  await expect(books).toHaveAttribute('title', 'Books');
  const account = sidebar.getByRole('button', { name: 'Open profile menu' });
  await expect(account).toHaveAttribute('title', /.+/);
  await account.click();
  await expect(page.getByRole('menuitem', { name: 'Profile Settings' })).toBeVisible();
  const menu = await page.getByRole('menu').boundingBox();
  expect(menu.x).toBeGreaterThanOrEqual(0);
  expect(menu.y).toBeGreaterThanOrEqual(0);
  expect(menu.y + menu.height).toBeLessThanOrEqual(900);
  expect(state.crashes).toEqual([]);
});

for (const [path, heading] of [['/dashboard', 'Dashboard page'], ['/books', 'Books page'], ['/media', 'Media page']]) {
  test(`Personal ${path} loads and refreshes without a workspace-access gate`, async ({ page }) => {
    let release;
    const meGate = new Promise((resolve) => { release = resolve; });
    const state = await fixture(page, { signedIn: true, initialRoute: path, preference: personal.id, failMe: true, meGate });
    const countAccessRequests = () => state.calls.filter((call) => call === '/api/v1/me').length;
    const pageHeading = page.getByRole('heading', { name: heading });
    const accessLoading = page.getByText('Loading workspace access…', { exact: true });

    try {
      await expect.poll(countAccessRequests).toBeGreaterThan(0);
      await expect(pageHeading).toBeVisible();
      await expect(accessLoading).toHaveCount(0);
      const requestsBeforeReload = countAccessRequests();

      await page.reload();
      await expect.poll(countAccessRequests).toBeGreaterThan(requestsBeforeReload);
      await expect(pageHeading).toBeVisible();
      await expect(accessLoading).toHaveCount(0);

      const unavailable = page.waitForResponse((response) =>
        new URL(response.url()).pathname === '/api/v1/me' && response.status() === 503
      );
      release();
      await unavailable;
    } finally {
      release();
    }

    await expect(pageHeading).toBeVisible();
    await expect(page.getByRole('button', { name: 'Retry workspace access' })).toHaveCount(0);
    expect(state.crashes).toEqual([]);
  });
}

test('switching from Enterprise to Personal does not repeat access validation after selection', async ({ page }) => {
  const state = await fixture(page, { signedIn: true, initialRoute: '/v2/enterprise-home?accountId=team-one' });
  await expect(page.getByRole('navigation', { name: 'Enterprise navigation' })).toBeVisible();
  await openProfileWorkspaces(page);
  let selectionRequests = 0;
  await page.route('**/api/v1/me', (route) => {
    selectionRequests += 1;
    return route.fulfill({
      status: selectionRequests === 1 ? 200 : 503,
      contentType: 'application/json',
      body: JSON.stringify(selectionRequests === 1
        ? { user: { id: 'owner', systemRole: 'USER' }, accounts: [personal, enterprise] }
        : { message: 'Workspace service unavailable' }),
    });
  });
  await page.getByRole('menuitemradio', { name: 'Personal account' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole('heading', { name: 'Dashboard page' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Personal navigation' })).toBeVisible();
  await expect(page.getByText('Loading workspace access…', { exact: true })).toHaveCount(0);
  expect(selectionRequests).toBe(1);
  expect(state.crashes).toEqual([]);
});

test('Enterprise website remains visible and wraps on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const website = `https://enterprise.example.test/${'organization-details/'.repeat(6)}`;
  const state = await fixture(page, { signedIn: true, initialRoute: '/v2/enterprise-home/administration?accountId=team-one',
    accounts: [personal, { ...enterprise, website }] });
  const link = page.getByRole('link', { name: website, exact: true });
  await expect(link).toBeVisible();
  await expect(link).toHaveAttribute('href', website);
  const bounds = await link.boundingBox();
  expect(bounds.x + bounds.width).toBeLessThanOrEqual(390);
  expect(bounds.height).toBeGreaterThan(20);
  await page.screenshot({ path: '/tmp/airabook-enterprise-website-mobile.png' });
  expect(state.crashes).toEqual([]);
});

for (const website of [null, 'javascript:alert(1)']) {
  test(`Enterprise overview handles an unavailable website (${website})`, async ({ page }) => {
    const state = await fixture(page, { signedIn: true, initialRoute: '/v2/enterprise-home/administration?accountId=team-one',
      accounts: [personal, { ...enterprise, website }] });
    await expect(page.getByText('Airabook Team · Manage your team and account access.')).toBeVisible();
    await expect(page.getByText('Website:', { exact: true })).toHaveCount(0);
    expect(state.crashes).toEqual([]);
  });
}

test('Enterprise owner can view and copy the API key in a compact dialog', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', {
    configurable: true, value: { writeText: async (value) => { window.copiedApiKey = value; } },
  }));
  const state = await fixture(page, { signedIn: true, initialRoute: '/v2/enterprise-home/administration?accountId=team-one' });
  const trigger = page.getByRole('button', { name: 'Get API key', exact: true });
  await expect(trigger).toBeVisible();
  expect(state.apiKeyRequests).toEqual([]);
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: 'Workspace API key' });
  await expect(dialog.getByLabel('API key', { exact: true })).toHaveValue('fixture-key-team-one');
  await expect(dialog.getByText('Website', { exact: true })).toBeVisible();
  await expect(dialog.getByText('https://example.test', { exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Copy key', exact: true }).click();
  await expect(dialog.getByRole('status')).toHaveText('API key copied to clipboard.');
  expect(await page.evaluate(() => window.copiedApiKey)).toBe('fixture-key-team-one');
  expect(state.apiKeyRequests).toEqual([{ accountId: 'team-one', method: 'GET', authorization: 'Bearer fixture-token' }]);
  const desktopBounds = await dialog.boundingBox();
  expect(desktopBounds.width).toBeLessThanOrEqual(448);
  await page.screenshot({ path: '/tmp/airabook-enterprise-api-key-desktop.png' });
  await page.setViewportSize({ width: 390, height: 844 });
  const mobileBounds = await dialog.boundingBox();
  expect(mobileBounds.x).toBeGreaterThanOrEqual(0);
  expect(mobileBounds.x + mobileBounds.width).toBeLessThanOrEqual(390);
  await page.screenshot({ path: '/tmp/airabook-enterprise-api-key-mobile.png' });
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await trigger.click();
  await expect(dialog.getByLabel('API key', { exact: true })).toHaveValue('fixture-key-team-one');
  await expect(dialog.getByRole('status')).toHaveCount(0);
  expect(state.apiKeyRequests).toHaveLength(2);
  expect(state.apiKeyRequests.every((request) => request.method === 'GET')).toBe(true);
  expect(state.crashes).toEqual([]);
});

test('Enterprise API key ignores a late response after switching workspaces', async ({ page }) => {
  const second = { ...enterprise, id: 'team-two', name: 'Second Team', slug: 'team-two' };
  const state = await fixture(page, { signedIn: true, accounts: [personal, enterprise, second], initialRoute: '/v2/enterprise-home/administration?accountId=team-one' });
  let firstRequest;
  await page.route((url) => url.pathname === '/api/v1/apiKey' && url.searchParams.get('accountId') === 'team-one',
    (route) => { firstRequest = route; });
  await page.getByRole('button', { name: 'Get API key', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Loading API key');
  await expect.poll(() => Boolean(firstRequest)).toBe(true);
  await page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).click();
  await openProfileWorkspaces(page);
  await page.getByRole('menuitemradio', { name: 'Second Team', exact: true }).click();
  await page.getByRole('link', { name: 'Administration', exact: true }).click();
  await expect(page.getByText('Second Team · Manage your team and account access.')).toBeVisible();
  await page.getByRole('button', { name: 'Get API key', exact: true }).click();
  const field = page.getByRole('dialog').getByLabel('API key', { exact: true });
  await expect(field).toHaveValue('fixture-key-team-two');
  await firstRequest.fulfill({ contentType: 'application/json', body: JSON.stringify({ status: true, data: { accountId: 'team-one', apiKey: 'old-workspace-key' } }) });
  await expect(field).toHaveValue('fixture-key-team-two');
  await expect(page.getByRole('dialog')).toContainText('Second Team');
  expect(state.crashes).toEqual([]);
});

for (const [status, message] of [[404, 'No API key is available'], [403, 'do not have permission'], [503, 'Service unavailable']]) {
  test(`Enterprise API key handles HTTP ${status} and retries`, async ({ page }) => {
    const state = await fixture(page, { signedIn: true, initialRoute: '/v2/enterprise-home/administration?accountId=team-one' });
    state.apiKeyStatus = status;
    state.apiKeyBody = { message: 'Service unavailable' };
    await page.getByRole('button', { name: 'Get API key', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('alert')).toContainText(message);
    await expect(dialog.getByLabel('API key', { exact: true })).toHaveCount(0);
    await expect(dialog.getByRole('button', { name: 'Copy key' })).toHaveCount(0);
    state.apiKeyStatus = 200;
    state.apiKeyBody = undefined;
    await dialog.getByRole('button', { name: 'Try again', exact: true }).click();
    await expect(dialog.getByLabel('API key', { exact: true })).toHaveValue('fixture-key-team-one');
    expect(state.apiKeyRequests).toHaveLength(2);
    expect(state.crashes).toEqual([]);
  });
}

test('Enterprise API key offers manual copying when clipboard access fails', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', {
    configurable: true, value: { writeText: async () => { throw new Error('Clipboard denied'); } },
  }));
  const state = await fixture(page, { signedIn: true, initialRoute: '/v2/enterprise-home/administration?accountId=team-one' });
  await page.getByRole('button', { name: 'Get API key', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Copy key', exact: true }).click();
  await expect(dialog.getByRole('alert')).toContainText('Select the key and copy it manually');
  await expect(dialog.getByLabel('API key', { exact: true })).toHaveValue('fixture-key-team-one');
  await expect(dialog.getByRole('button', { name: 'Copied', exact: true })).toHaveCount(0);
  expect(state.crashes).toEqual([]);
});

for (const role of ['ADMIN', 'MEMBER']) {
  test(`Enterprise ${role} cannot open the API key dialog`, async ({ page }) => {
    const state = await fixture(page, { signedIn: true, accounts: [personal, { ...enterprise, role }], initialRoute: '/v2/enterprise-home/administration?accountId=team-one' });
    await expect(page.getByText('Airabook Team · Manage your team and account access.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Get API key', exact: true })).toHaveCount(0);
    expect(state.apiKeyRequests).toEqual([]);
  });
}

test('System Admin can retrieve an API key from an Enterprise workspace', async ({ page }) => {
  await fixture(page, { signedIn: true, systemRole: 'SYSTEM_ADMIN', accounts: [personal, { ...enterprise, role: 'MEMBER' }], initialRoute: '/v2/enterprise-home/administration?accountId=team-one' });
  await page.getByRole('button', { name: 'Get API key', exact: true }).click();
  await expect(page.getByRole('dialog').getByLabel('API key', { exact: true })).toHaveValue('fixture-key-team-one');
});

test('Enterprise API key rejects a response for a different account', async ({ page }) => {
  const state = await fixture(page, { signedIn: true, initialRoute: '/v2/enterprise-home/administration?accountId=team-one' });
  state.apiKeyBody = { status: true, data: { accountId: 'other-account', apiKey: 'wrong-workspace-key' } };
  await page.getByRole('button', { name: 'Get API key', exact: true }).click();
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('Unable to read the API key for this workspace');
  await expect(page.getByLabel('API key', { exact: true })).toHaveCount(0);
  expect(state.crashes).toEqual([]);
});

test('existing API key dialog loads on click, copies, and fetches fresh after closing', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (value) => { window.copiedTestKey = value; } } }));
  const state = await fixture(page, { signedIn: true, initialRoute: '/v2/enterprise-home/administration?accountId=team-one' });
  await expect(page.getByRole('button', { name: 'Get API key' })).toBeVisible();
  expect(state.apiKeyRequests || []).toHaveLength(0);
  await page.getByRole('button', { name: 'Get API key' }).click();
  const field = page.getByLabel('API key', { exact: true });
  await expect(field).toHaveValue('fixture-key-team-one');
  await page.getByRole('button', { name: 'Copy key' }).click();
  await expect(page.getByText('API key copied to clipboard.', { exact: true })).toBeVisible();
  expect(await page.evaluate(() => window.copiedTestKey)).toBe('fixture-key-team-one');
  expect(state.apiKeyRequests).toEqual([{ accountId: 'team-one', authorization: 'Bearer fixture-token', method: 'GET' }]);
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(field).toHaveCount(0);
  state.apiKeyBody = { status: true, data: { accountId: 'team-one', apiKey: 'test-only-fresh-key' } };
  await page.getByRole('button', { name: 'Get API key' }).click();
  await expect(field).toHaveValue('test-only-fresh-key');
  expect(state.apiKeyRequests).toHaveLength(2);
  expect(state.crashes).toEqual([]);
});

for (const [role, systemRole, visible] of [['ADMIN', 'USER', false], ['MEMBER', 'USER', false], ['MEMBER', 'SYSTEM_ADMIN', true]]) {
  test(`API key visibility follows backend permissions for ${role}/${systemRole}`, async ({ page }) => {
    const state = await fixture(page, { signedIn: true, systemRole, accounts: [personal, { ...enterprise, role }], initialRoute: '/v2/enterprise-home/administration?accountId=team-one' });
    await expect(page.getByRole('heading', { name: 'Organization Overview' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Get API key' })).toHaveCount(visible ? 1 : 0);
    expect(state.apiKeyRequests || []).toHaveLength(0);
    expect(state.crashes).toEqual([]);
  });
}

for (const status of [403, 404]) {
  test(`API key HTTP ${status} shows an error and can retry`, async ({ page }) => {
    const state = await fixture(page, { signedIn: true, initialRoute: '/v2/enterprise-home/administration?accountId=team-one' });
    state.apiKeyStatus = status;
    state.apiKeyBody = { message: 'Workspace owner permission is required to view API keys' };
    await page.getByRole('button', { name: 'Get API key' }).click();
    await expect(page.getByRole('dialog').getByRole('alert')).toContainText(status === 404 ? 'No API key is available' : 'do not have permission');
    await expect(page.getByLabel('API key', { exact: true })).toHaveCount(0);
    state.apiKeyStatus = 200;
    state.apiKeyBody = { status: true, data: { accountId: 'team-one', apiKey: 'test-only-recovered-key' } };
    await page.getByRole('button', { name: 'Try again', exact: true }).click();
    await expect(page.getByLabel('API key', { exact: true })).toHaveValue('test-only-recovered-key');
    expect(state.crashes).toEqual([]);
  });
}

test('API key dialog rejects a response belonging to another workspace', async ({ page }) => {
  const state = await fixture(page, { signedIn: true, initialRoute: '/v2/enterprise-home/administration?accountId=team-one' });
  state.apiKeyBody = { status: true, data: { accountId: 'team-two', apiKey: 'wrong-workspace-test-key' } };
  await page.getByRole('button', { name: 'Get API key' }).click();
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('Unable to read');
  await expect(page.getByLabel('API key', { exact: true })).toHaveCount(0);
  expect(state.crashes).toEqual([]);
});

test('Administration preloads on the dashboard, deduplicates an in-flight fetch, and reuses fresh data', async ({ page }) => {
  let release;
  const meGate = new Promise((resolve) => { release = resolve; });
  const state = await fixture(page, { signedIn: true, initialRoute: '/v2/enterprise-home?accountId=team-one', meGate });
  let releaseMembers;
  state.memberGate = new Promise((resolve) => { releaseMembers = resolve; });
  const memberPath = '/api/v1/enterprise/accounts/team-one/members';
  release();
  await expect(page.getByRole('heading', { name: 'Dashboard page' })).toBeVisible();
  await expect.poll(() => state.calls.filter((call) => call === memberPath).length).toBe(1);
  try {
    await page.getByRole('link', { name: 'Administration', exact: true }).click();
    await expect(page.getByText('Loading team…', { exact: true })).toBeVisible();
    expect(state.calls.filter((call) => call === memberPath)).toHaveLength(1);
  } finally { releaseMembers(); }
  await expect(page.getByRole('row', { name: /Saroj \(you\)/ })).toBeVisible();
  const count = state.calls.length;
  for (let visit = 0; visit < 2; visit += 1) {
    await page.getByRole('link', { name: 'Dashboard', exact: true }).click();
    await page.getByRole('link', { name: 'Administration', exact: true }).click();
    await expect(page.getByRole('row', { name: /Saroj \(you\)/ })).toBeVisible();
    await expect(page.getByText('Loading administration…', { exact: true })).toHaveCount(0);
    await expect(page.getByText('Loading team…', { exact: true })).toHaveCount(0);
  }
  expect(state.calls).toHaveLength(count);
  expect(state.crashes).toEqual([]);
});

test('Administration keeps organization caches separate when switching back and forth', async ({ page }) => {
  let release;
  const meGate = new Promise((resolve) => { release = resolve; });
  const second = { ...enterprise, id: 'team-two', name: 'Second Team' };
  const state = await fixture(page, { signedIn: true, initialRoute: '/v2/enterprise-home?accountId=team-one', accounts: [personal, enterprise, second], meGate });
  state.membersByAccount = {
    'team-one': [{ userId: 'one', displayName: 'First Organization Member', role: 'MEMBER', status: 'ACTIVE' }],
    'team-two': [{ userId: 'two', displayName: 'Second Organization Member', role: 'MEMBER', status: 'ACTIVE' }],
  };
  release();
  await page.getByRole('link', { name: 'Administration', exact: true }).click();
  await expect(page.getByText('First Organization Member', { exact: true })).toBeVisible();
  await openProfileWorkspaces(page);
  await page.getByRole('menuitemradio', { name: 'Second Team' }).click();
  await page.getByRole('link', { name: 'Administration', exact: true }).click();
  await expect(page.getByText('Second Organization Member', { exact: true })).toBeVisible();
  await expect(page.getByText('First Organization Member', { exact: true })).toHaveCount(0);
  await openProfileWorkspaces(page);
  await page.getByRole('menuitemradio', { name: 'Airabook Team' }).click();
  await page.getByRole('link', { name: 'Administration', exact: true }).click();
  await expect(page.getByText('First Organization Member', { exact: true })).toBeVisible();
  await expect(page.getByText('Second Organization Member', { exact: true })).toHaveCount(0);
  expect(state.calls.filter((call) => call.endsWith('/members'))).toHaveLength(2);
  expect(state.crashes).toEqual([]);
});

test('Administration manual refresh updates cached data without hiding the existing team', async ({ page }) => {
  const state = await fixture(page, { signedIn: true, initialRoute: '/v2/enterprise-home/administration?accountId=team-one' });
  await expect(page.getByRole('row', { name: /Saroj \(you\)/ })).toBeVisible();
  state.membersByAccount['team-one'] = [{ userId: 'new', displayName: 'Updated Member', role: 'MEMBER', status: 'ACTIVE' }];
  let release;
  state.memberGate = new Promise((resolve) => { release = resolve; });
  await page.getByRole('button', { name: 'Refresh team' }).click();
  try {
    await expect(page.getByText('Updating team…', { exact: true })).toBeVisible();
    await expect(page.getByRole('row', { name: /Saroj \(you\)/ })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Refresh team' })).toBeDisabled();
  } finally { release(); }
  await expect(page.getByText('Updated Member', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Dashboard', exact: true }).click();
  await page.getByRole('link', { name: 'Administration', exact: true }).click();
  await expect(page.getByText('Updated Member', { exact: true })).toBeVisible();
  expect(state.calls.filter((call) => call.endsWith('/members'))).toHaveLength(2);
  expect(state.crashes).toEqual([]);
});

test('failed Administration prefetch leaves the dashboard usable and supports retry on entry', async ({ page }) => {
  let release;
  const meGate = new Promise((resolve) => { release = resolve; });
  const state = await fixture(page, { signedIn: true, initialRoute: '/v2/enterprise-home?accountId=team-one', meGate });
  state.memberStatus = 503;
  release();
  await expect.poll(() => state.calls.some((call) => call.endsWith('/members'))).toBe(true);
  await expect(page.getByRole('heading', { name: 'Dashboard page' })).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await page.getByRole('link', { name: 'Administration', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Team data unavailable');
  state.memberStatus = 200;
  await page.getByRole('button', { name: 'Retry team data' }).click();
  await expect(page.getByRole('row', { name: /Saroj \(you\)/ })).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  expect(state.crashes).toEqual([]);
});

test('access-denied team responses hide cached rows and privileged controls', async ({ page }) => {
  const state = await fixture(page, { signedIn: true, initialRoute: '/v2/enterprise-home/administration?accountId=team-one' });
  await expect(page.getByRole('row', { name: /Saroj \(you\)/ })).toBeVisible();
  state.memberStatus = 403;
  await page.getByRole('button', { name: 'Refresh team' }).click();
  await expect(page.getByRole('alert')).toContainText('Team data unavailable');
  await expect(page.getByRole('row', { name: /Saroj \(you\)/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Invite user', exact: true })).toHaveCount(0);
  state.memberStatus = 200;
  await page.getByRole('button', { name: 'Retry team data' }).click();
  await expect(page.getByRole('row', { name: /Saroj \(you\)/ })).toBeVisible();
  expect(state.crashes).toEqual([]);
});

test('Administration caches invitation filters separately and removes privileged data after demotion', async ({ page }) => {
  let release;
  const meGate = new Promise((resolve) => { release = resolve; });
  const state = await fixture(page, { signedIn: true, initialRoute: '/v2/enterprise-home/administration?accountId=team-one', meGate });
  state.invitationsByAccount['team-one'] = [
    { invitationId: 'pending', invitedUserDisplayName: 'Pending Person', role: 'MEMBER', status: 'PENDING' },
    { invitationId: 'accepted', invitedUserDisplayName: 'Accepted Person', role: 'MEMBER', status: 'ACCEPTED' },
  ];
  release();
  await expect(page.getByText('Pending Person', { exact: true })).toBeVisible();
  await page.getByLabel('Invitation status').selectOption('ACCEPTED');
  await expect(page.getByText('Accepted Person', { exact: true })).toBeVisible();
  await page.getByLabel('Invitation status').selectOption('PENDING');
  await expect(page.getByText('Pending Person', { exact: true })).toBeVisible();
  expect(state.invitationRequests).toHaveLength(2);
  state.accounts = [personal, { ...enterprise, role: 'MEMBER' }];
  await page.getByRole('button', { name: 'Refresh team' }).click();
  await expect(page.getByText('Pending Person', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Invite user', exact: true })).toHaveCount(0);
  await expect(page.getByLabel('Invitation status')).toHaveCount(0);
  await page.getByRole('link', { name: 'Dashboard', exact: true }).click();
  await page.getByRole('link', { name: 'Administration', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Invite user', exact: true })).toHaveCount(0);
  expect(state.invitationRequests).toHaveLength(2);
  expect(state.crashes).toEqual([]);
});

test('Administration clears its cache on sign-out, even when the same user signs in again', async ({ page }) => {
  const state = await fixture(page, { signedIn: true, initialRoute: '/v2/enterprise-home/administration?accountId=team-one' });
  await expect(page.getByRole('row', { name: /Saroj \(you\)/ })).toBeVisible();
  await page.getByRole('button', { name: 'Open profile menu' }).click();
  await page.getByRole('menuitem', { name: 'Sign out', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible();
  state.membersByAccount['team-one'] = [{ userId: 'after', displayName: 'New Session Member', role: 'MEMBER', status: 'ACTIVE' }];
  await login(page);
  await page.getByRole('button', { name: 'Airabook Team', exact: true }).click();
  await page.getByRole('link', { name: 'Administration', exact: true }).click();
  await expect(page.getByText('New Session Member', { exact: true })).toBeVisible();
  await expect(page.getByRole('row', { name: /Saroj \(you\)/ })).toHaveCount(0);
  expect(state.calls.filter((call) => call.endsWith('/members'))).toHaveLength(2);
  expect(state.crashes).toEqual([]);
});

test('Administration isolates query observers when the authenticated user changes directly', async ({ page }) => {
  const state = await fixture(page, { signedIn: true, initialRoute: '/v2/enterprise-home/administration?accountId=team-one' });
  await expect(page.getByRole('row', { name: /Saroj \(you\)/ })).toBeVisible();
  state.membersByAccount['team-one'] = [{ userId: 'second-session', displayName: 'Second User Team Data', role: 'MEMBER', status: 'ACTIVE' }];
  await page.evaluate(() => window.fixtureSwitchUser('second-fixture-user'));
  await expect(page.getByText('Second User Team Data', { exact: true })).toBeVisible();
  await expect(page.getByRole('row', { name: /Saroj \(you\)/ })).toHaveCount(0);
  await page.getByRole('link', { name: 'Dashboard', exact: true }).click();
  await page.getByRole('link', { name: 'Administration', exact: true }).click();
  await expect(page.getByText('Second User Team Data', { exact: true })).toBeVisible();
  expect(state.calls.filter((call) => call.endsWith('/members'))).toHaveLength(2);
  expect(state.crashes).toEqual([]);
});

test('Administration shows stale cached rows while revalidating in the background', async ({ page }) => {
  await page.clock.install();
  const state = await fixture(page, { signedIn: true, initialRoute: '/v2/enterprise-home/administration?accountId=team-one' });
  await expect(page.getByRole('row', { name: /Saroj \(you\)/ })).toBeVisible();
  await page.getByRole('link', { name: 'Dashboard', exact: true }).click();
  state.membersByAccount['team-one'] = [{ userId: 'fresh', displayName: 'Fresh Member', role: 'MEMBER', status: 'ACTIVE' }];
  let release;
  state.memberGate = new Promise((resolve) => { release = resolve; });
  await page.clock.fastForward(61_000);
  await page.getByRole('link', { name: 'Administration', exact: true }).click();
  try {
    await expect(page.getByRole('row', { name: /Saroj \(you\)/ })).toBeVisible();
    await expect(page.getByText('Loading team…', { exact: true })).toHaveCount(0);
    await expect.poll(() => state.calls.filter((call) => call.endsWith('/members')).length).toBe(2);
  } finally { release(); }
  await expect(page.getByText('Fresh Member', { exact: true })).toBeVisible();
  expect(state.crashes).toEqual([]);
});

test('Enterprise choice opens the shared dashboard and Administration survives refresh', async ({ page }) => {
  const second = { ...enterprise, id: 'team-two', name: 'Second Team', slug: 'team-two' };
  const state = await fixture(page, { accounts: [personal, enterprise, second] });
  await login(page);
  await expect(page.getByRole('button', { name: 'Second Team', exact: true })).toHaveCSS('border-radius', '7px');
  await page.getByRole('button', { name: 'Second Team', exact: true }).click();
  await expect(page).toHaveURL(/\/v2\/enterprise-home\?accountId=team-two$/);
  await expect(page.getByRole('heading', { name: 'Dashboard page' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Airabook Enterprise home' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Books', exact: true })).toBeVisible();
  await expect.poll(() => state.calls.includes('/api/v1/enterprise/accounts/team-two/members')).toBe(true);
  await page.getByRole('link', { name: 'Administration', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Organization Overview' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Dashboard', exact: true })).not.toHaveAttribute('aria-current', 'page');
  await expect(page.getByText('Second Team · Manage your team and account access.')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Second Team · Manage your team and account access.')).toBeVisible();
  expect(state.calls).toContain('/api/v1/enterprise/accounts/team-two/members');
  expect(state.crashes).toEqual([]);
});

test('Enterprise shares the creation landing page and content navigation, Personal has no Administration', async ({ page }) => {
  const state = await fixture(page, { signedIn: true, initialRoute: '/dashboard', realDashboard: true, withBooks: true });
  await expect(page.getByRole('heading', { name: 'What do you want to create?' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Administration', exact: true })).toHaveCount(0);
  await openProfileWorkspaces(page);
  await page.getByRole('menuitemradio', { name: 'Airabook Team' }).click();
  await expect(page.getByRole('heading', { name: 'What do you want to create?' })).toBeVisible();
  const nav = page.getByRole('navigation', { name: 'Enterprise navigation' });
  await expect(nav).toBeVisible();
  await expect(nav.getByRole('link', { name: 'Dashboard', exact: true })).toHaveAttribute('aria-current', 'page');
  await expect(nav.getByRole('link', { name: 'Movies', exact: true })).toBeVisible();
  await expect(nav.getByRole('link', { name: 'Asset Registry', exact: true })).toBeVisible();
  await expect(page.locator('aside').getByRole('button', { name: 'Search', exact: true })).toBeVisible();
  await page.screenshot({ path: '/tmp/airabook-enterprise-shared-dashboard.png' });
  await nav.getByRole('link', { name: 'Books', exact: true }).click();
  await expect(page).toHaveURL(/\/books\?accountId=team-one$/);
  await expect(page.getByRole('heading', { name: 'Books page' })).toBeVisible();
  await page.reload();
  await expect(nav).toBeVisible();
  await expect(nav.getByRole('link', { name: 'Books', exact: true })).toHaveAttribute('aria-current', 'page');
  await nav.getByRole('link', { name: 'Administration', exact: true }).click();
  await expect(page).toHaveURL(/\/v2\/enterprise-home\/administration\?accountId=team-one$/);
  await expect(page.getByRole('heading', { name: 'Organization Overview' })).toBeVisible();
  await expect(nav.getByRole('link', { name: 'Administration', exact: true })).toHaveAttribute('aria-current', 'page');
  await page.screenshot({ path: '/tmp/airabook-enterprise-shared-administration.png' });
  await openProfileWorkspaces(page);
  await page.getByRole('menuitemradio', { name: 'Personal account' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole('heading', { name: 'What do you want to create?' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Administration', exact: true })).toHaveCount(0);
  expect(state.crashes).toEqual([]);
});

test('Enterprise mobile drawer opens Administration and returns to the shared dashboard', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const state = await fixture(page, { signedIn: true, initialRoute: '/v2/enterprise-home?accountId=team-one' });
  await page.getByRole('button', { name: 'Open enterprise navigation' }).click();
  await page.getByRole('link', { name: 'Administration', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Organization Overview' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Close enterprise navigation' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Open enterprise navigation' }).click();
  await expect(page.getByRole('link', { name: 'Administration', exact: true })).toHaveAttribute('aria-current', 'page');
  await page.screenshot({ path: '/tmp/airabook-enterprise-shared-mobile.png' });
  await page.getByRole('link', { name: 'Dashboard', exact: true }).click();
  await expect(page).toHaveURL(/\/v2\/enterprise-home\?accountId=team-one$/);
  await expect(page.getByRole('heading', { name: 'Dashboard page' })).toBeVisible();
  expect(state.crashes).toEqual([]);
});

test('Enterprise context survives page actions without account query parameters', async ({ page }) => {
  const state = await fixture(page, { signedIn: true, initialRoute: '/books?accountId=team-one' });
  await expect(page.getByRole('navigation', { name: 'Enterprise navigation' })).toBeVisible();
  await page.getByRole('button', { name: 'Open profile menu' }).click();
  await page.getByRole('menuitem', { name: 'Profile Settings' }).click();
  await expect(page).toHaveURL(/\/settings\?accountId=team-one$/);
  // Simulate an existing page's ordinary absolute navigation through browser history.
  await page.evaluate(() => {
    history.pushState({}, '', '/book/example?chapter=chapter-one#saved');
    dispatchEvent(new PopStateEvent('popstate'));
  });
  await expect(page).toHaveURL(/\/book\/example\?chapter=chapter-one&accountId=team-one#saved$/);
  await expect(page.getByRole('navigation', { name: 'Enterprise navigation' })).toBeVisible();
  await openProfileWorkspaces(page);
  await expect(page.getByRole('menuitemradio', { name: 'Airabook Team' })).toHaveAttribute('aria-checked', 'true');
  expect(state.crashes).toEqual([]);
});

for (const [path, heading] of [
  ['/v2/enterprise-home', 'What do you want to create?'],
  ['/books', 'Books page'], ['/movies', 'Movies page'], ['/media', 'Media page'],
]) {
  test(`Enterprise ${path} renders before workspace validation on entry and refresh`, async ({ page }) => {
    let release;
    const meGate = new Promise((resolve) => { release = resolve; });
    const state = await fixture(page, {
      signedIn: true, initialRoute: `${path}?accountId=team-one`, meGate,
      realDashboard: path === '/v2/enterprise-home', withBooks: true,
    });
    try {
      await expect(page.getByRole('heading', { name: heading })).toBeVisible();
      await expect(page.getByText('Loading workspace access…', { exact: true })).toHaveCount(0);
      await expect(page.getByRole('link', { name: 'Airabook Personal home' })).toHaveCount(0);
      const nav = page.getByRole('navigation', { name: 'Enterprise navigation' });
      await expect(nav).toBeVisible();
      await expect(nav.getByRole('link', { name: 'Books', exact: true })).toHaveAttribute('href', '/books?accountId=team-one');
      await expect(nav.getByRole('link', { name: 'Administration', exact: true })).toBeVisible();
      if (path === '/v2/enterprise-home') await page.screenshot({ path: '/tmp/airabook-enterprise-immediate-dashboard.png' });
      await page.reload();
      await expect(page.getByRole('heading', { name: heading })).toBeVisible();
      await expect(nav).toBeVisible();
      await expect(page.getByText('Loading workspace access…', { exact: true })).toHaveCount(0);
      expect(state.calls.filter((call) => call === '/api/v1/me').length).toBeGreaterThan(0);
    } finally { release(); }
    await expectActiveWorkspace(page, 'Airabook Team');
    expect(state.crashes).toEqual([]);
  });
}

test('Administration waits for validated access while common navigation remains visible', async ({ page }) => {
  let release;
  const meGate = new Promise((resolve) => { release = resolve; });
  const state = await fixture(page, { signedIn: true, initialRoute: '/v2/enterprise-home/administration?accountId=team-one', meGate });
  try {
    await expect(page.getByText('Loading administration…', { exact: true })).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Enterprise navigation' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Invite user', exact: true })).toHaveCount(0);
    expect(state.calls.some((call) => call.endsWith('/members'))).toBe(false);
  } finally { release(); }
  await expect(page.getByRole('heading', { name: 'Organization Overview' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Invite user', exact: true })).toBeVisible();
  expect(state.crashes).toEqual([]);
});

test('Enterprise shared-page access errors keep content visible and support retry', async ({ page }) => {
  const state = await fixture(page, { signedIn: true, initialRoute: '/v2/enterprise-home?accountId=team-one', failMe: true });
  await expect(page.getByRole('navigation', { name: 'Enterprise navigation' })).toBeVisible();
  state.failMe = true;
  await page.getByRole('link', { name: 'Books', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Workspace service unavailable');
  await expect(page.locator('aside').getByRole('button', { name: 'Search', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Books page' })).toBeVisible();
  state.failMe = false;
  await page.getByRole('button', { name: 'Retry workspace access' }).click();
  await expect(page.getByRole('heading', { name: 'Books page' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Enterprise navigation' })).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  expect(state.crashes).toEqual([]);
});

test('unauthorized Enterprise account on shared content returns to the chooser', async ({ page }) => {
  const state = await fixture(page, { signedIn: true, initialRoute: '/books?accountId=removed-team', preference: enterprise.id });
  await expect(page.getByRole('heading', { name: 'Choose a workspace' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Books page' })).toHaveCount(0);
  expect(state.crashes).toEqual([]);
});

test('inactive workspaces and Enterprise ADMIN do not create platform Admin choice', async ({ page }) => {
  await fixture(page, { accounts: [personal, { ...enterprise, role: 'ADMIN' }, { ...enterprise, id: 'suspended', name: 'Suspended Team', membershipStatus: 'SUSPENDED' }, { ...enterprise, id: 'inactive', name: 'Inactive Team', accountStatus: 'SUSPENDED' }] });
  await login(page);
  await expect(page.getByLabel('Available destinations').getByRole('button')).toHaveCount(2);
  await expect(page.getByRole('button', { name: 'Suspended Team' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Admin dashboard' })).toHaveCount(0);
});

test('revoked membership during selection cannot open a stale workspace', async ({ page }) => {
  const state = await fixture(page);
  await login(page);
  await expect(page.getByRole('button', { name: 'Airabook Team' })).toBeVisible();
  state.accounts = [personal];
  await page.getByRole('button', { name: 'Airabook Team' }).click();
  await expect(page.getByRole('alert')).toContainText('no longer available');
  await expect(page.getByRole('button', { name: 'Airabook Team' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Personal account' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
});

test('removed System Admin role is revalidated before entry', async ({ page }) => {
  const state = await fixture(page, { systemRole: 'SYSTEM_ADMIN' });
  await login(page);
  await expect(page.getByRole('button', { name: 'Admin dashboard' })).toBeVisible();
  state.systemRole = 'USER';
  await page.getByRole('button', { name: 'Admin dashboard' }).click();
  await expect(page.getByRole('alert')).toContainText('System Admin access is no longer available');
  await expect(page.getByRole('button', { name: 'Admin dashboard' })).toHaveCount(0);
  await expect(page.getByTestId('admin-shell')).toHaveCount(0);
});

test('backend failure stays on chooser and supports retry instead of guessing a workspace', async ({ page }) => {
  const state = await fixture(page);
  state.failMe = true;
  await login(page);
  await expect(page.getByRole('alert')).toContainText('Workspace service unavailable');
  await expect(page).toHaveURL(/\/v2\/chooseWorkspace$/);
  state.failMe = false;
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('button', { name: 'Airabook Team' })).toBeVisible();
});

test('unauthorized explicit Enterprise link returns to chooser, not another workspace', async ({ page }) => {
  const state = await fixture(page, { signedIn: true, initialRoute: '/v2/enterprise-home?accountId=removed-team', preference: enterprise.id });
  await expect(page.getByRole('heading', { name: 'Choose a workspace' })).toBeVisible();
  expect(state.calls.filter((path) => path.endsWith('/members'))).toEqual([]);
});

test('Personal deep-link return preserves query and hash after selection', async ({ page }) => {
  await fixture(page, { from: { pathname: '/books', search: '?sort=recent', hash: '#saved' } });
  await login(page);
  await page.getByRole('button', { name: 'Personal account' }).click();
  await expect(page).toHaveURL(/\/books\?sort=recent#saved$/);
});

test('chooser supports keyboard selection and mobile Admin navigation', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await fixture(page, { signedIn: true, systemRole: 'SYSTEM_ADMIN', initialRoute: '/v2/chooseWorkspace' });
  const admin = page.getByRole('button', { name: 'Admin dashboard' });
  await expect(admin).toBeVisible();
  await admin.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('admin-shell')).toBeVisible();
  await openProfileWorkspaces(page);
  await page.getByRole('menuitemradio', { name: 'Personal account' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByTestId('workspace-chooser')).toHaveCount(0);
});

for (const initialRoute of ['/login', '/signup', '/v2/personal-signup']) {
  test(`${initialRoute} Google authentication uses the same workspace chooser`, async ({ page }) => {
    await fixture(page, { initialRoute });
    await page.getByRole('button', { name: /Google/ }).click();
    await expect(page.getByRole('heading', { name: 'Choose a workspace' })).toBeVisible();
  });
}

test('legacy email login uses the workspace chooser', async ({ page }) => {
  await fixture(page, { initialRoute: '/login' });
  await page.getByPlaceholder('Email address', { exact: true }).fill('saroj@example.test');
  await page.getByPlaceholder('Password', { exact: true }).fill('test-only-password');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Choose a workspace' })).toBeVisible();
});

test('direct platform Admin link cannot render Admin shell for an Enterprise ADMIN', async ({ page }) => {
  await fixture(page, { signedIn: true, accounts: [personal, { ...enterprise, role: 'ADMIN' }], initialRoute: '/admin/enterprise-approvals' });
  await expect(page.getByRole('heading', { name: 'Choose a workspace' })).toBeVisible();
  await expect(page.getByTestId('admin-shell')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Admin dashboard' })).toHaveCount(0);
});

test('signed-out chooser redirects to login', async ({ page }) => {
  const state = await fixture(page, { initialRoute: '/v2/chooseWorkspace' });
  await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible();
  expect(state.calls).toEqual([]);
});

test('no active memberships shows an honest empty state, not a Personal destination', async ({ page }) => {
  await fixture(page, { accounts: [], signedIn: true, initialRoute: '/v2/chooseWorkspace' });
  await expect(page.getByText('No active workspaces are available.', { exact: false })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Personal account' })).toHaveCount(0);
});

test('Invitations page preserves the desktop sidebar and top navigation through refresh', async ({ page }) => {
  const state = await fixture(page, { signedIn: true, initialRoute: '/dashboard' });
  await page.getByRole('link', { name: 'Invitations & requests', exact: true }).click();
  await expect(page).toHaveURL(/\/v2\/workspaces$/);
  await expect(page.getByRole('heading', { name: 'Your Airabook workspaces' })).toBeVisible();
  await expect(page.locator('aside')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Invitations & requests', exact: true })).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('aside').getByRole('button', { name: 'Search', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Open profile menu' })).toBeVisible();
  await expect(page.getByTestId('workspace-chooser')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Invitations for you' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Request workspace', exact: true })).toHaveCSS('border-radius', '7px');
  await expect(page.locator('article').first()).toHaveCSS('border-radius', '10px');
  await page.screenshot({ path: '/tmp/airabook-invitations-with-layout.png' });
  await page.reload();
  await expect(page.locator('aside')).toBeVisible();
  await expect(page.locator('aside').getByRole('button', { name: 'Search', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Your Airabook workspaces' })).toBeVisible();
  await page.getByRole('link', { name: '← Dashboard', exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.locator('aside')).toBeVisible();
  expect(state.crashes).toEqual([]);
});

test('Invitations page keeps the mobile top bar and accessible navigation drawer', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const state = await fixture(page, { signedIn: true, initialRoute: '/dashboard' });
  await page.getByRole('button', { name: 'Open personal navigation' }).click();
  await page.getByRole('link', { name: 'Invitations & requests', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Your Airabook workspaces' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Open personal navigation' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Open profile menu' })).toBeVisible();
  await page.getByRole('button', { name: 'Open personal navigation' }).click();
  await expect(page.getByRole('link', { name: 'Invitations & requests', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Invitations & requests', exact: true })).toHaveAttribute('aria-current', 'page');
  await page.getByRole('link', { name: 'Dashboard', exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  expect(state.crashes).toEqual([]);
});

test('Invitations page retains its shell while loading and when the API fails', async ({ page }) => {
  const state = await fixture(page, { signedIn: true, initialRoute: '/dashboard' });
  let release;
  const pending = new Promise((resolve) => { release = resolve; });
  await page.route('**/api/v1/me', async (route) => {
    await pending;
    await route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ message: 'Workspace service unavailable' }) });
  });
  await page.getByRole('link', { name: 'Invitations & requests', exact: true }).click();
  await expect(page.getByText('Loading workspace access…', { exact: true })).toBeVisible();
  await expect(page.locator('aside')).toBeVisible();
  await expect(page.locator('aside').getByRole('button', { name: 'Search', exact: true })).toBeVisible();
  release();
  await expect(page.getByRole('alert')).toContainText('Workspace service unavailable');
  await expect(page.locator('aside')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Open profile menu' })).toBeVisible();
  expect(state.crashes).toEqual([]);
});

test('Invitations page remains protected when signed out', async ({ page }) => {
  const state = await fixture(page, { initialRoute: '/v2/workspaces' });
  await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible();
  await expect(page.locator('aside')).toHaveCount(0);
  expect(state.calls).toEqual([]);
});

/** The account menu is where the active workspace has its name. */
async function expectActiveWorkspace(page, name) {
  await page.getByRole('button', { name: 'Open profile menu' }).click();
  await expect(page.getByRole('menuitem', { name: /Switch workspace/ })).toContainText(name);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menu')).toHaveCount(0);
}

async function openProfileWorkspaces(page) {
  await page.getByRole('button', { name: 'Open profile menu' }).click();
  await expect(page.getByText('saroj@example.test', { exact: true }).first()).toBeVisible();
  await page.getByRole('menuitem', { name: /Switch workspace/ }).click();
  await expect(page.getByRole('menuitemradio', { name: 'Personal account' })).toBeVisible();
}

test('profile menu switches directly across Personal, Enterprise, and System Admin shells', async ({ page }) => {
  const state = await fixture(page, { signedIn: true, systemRole: 'SYSTEM_ADMIN', initialRoute: '/dashboard' });
  await openProfileWorkspaces(page);
  await expect(page.getByRole('menuitemradio')).toHaveCount(3);
  await expect(page.getByRole('menuitemradio', { name: 'Personal account' })).toHaveAttribute('aria-checked', 'true');
  await page.getByRole('menuitemradio', { name: 'Airabook Team' }).click();
  await expect(page).toHaveURL(/enterprise-home\?accountId=team-one$/);
  await expect(page.getByRole('navigation', { name: 'Enterprise navigation' })).toBeVisible();
  await expectActiveWorkspace(page, 'Airabook Team');
  await openProfileWorkspaces(page);
  await expect(page.getByRole('menuitemradio', { name: 'Airabook Team' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByRole('menuitemradio', { name: 'Personal account' })).toHaveAttribute('aria-checked', 'false');
  await page.screenshot({ path: '/tmp/airabook-enterprise-profile-switcher.png' });
  await page.getByRole('menuitemradio', { name: 'Admin dashboard' }).click();
  await expect(page.getByTestId('admin-shell')).toBeVisible();
  await openProfileWorkspaces(page);
  await expect(page.getByRole('menuitemradio', { name: 'Admin dashboard' })).toHaveAttribute('aria-checked', 'true');
  await page.getByRole('menuitemradio', { name: 'Personal account' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByTestId('workspace-chooser')).toHaveCount(0);
  expect(state.crashes).toEqual([]);
});

test('Enterprise profile switches organizations and persists the exact account', async ({ page }) => {
  const second = { ...enterprise, id: 'team-two', name: 'Second Team', slug: 'team-two' };
  const state = await fixture(page, { signedIn: true, initialRoute: '/v2/enterprise-home?accountId=team-one', accounts: [personal, enterprise, second] });
  await expect(page.getByRole('navigation', { name: 'Enterprise navigation' })).toBeVisible();
  await expectActiveWorkspace(page, 'Airabook Team');
  await expect(page.getByRole('button', { name: 'Switch workspace', exact: true })).toHaveCount(0);
  await openProfileWorkspaces(page);
  await page.getByRole('menuitemradio', { name: 'Second Team' }).click();
  await expect(page.getByRole('heading', { name: 'Dashboard page' })).toBeVisible();
  await expectActiveWorkspace(page, 'Second Team');
  await expect(page).toHaveURL(/accountId=team-two$/);
  expect(await page.evaluate(() => localStorage.getItem('airabook:selected-workspace:fixture-user'))).toBe('team-two');
  await openProfileWorkspaces(page);
  await expect(page.getByRole('menuitemradio', { name: 'Second Team' })).toHaveAttribute('aria-checked', 'true');
  await expect.poll(() => state.calls.includes('/api/v1/enterprise/accounts/team-two/members')).toBe(true);
  expect(state.crashes).toEqual([]);
});

test('Enterprise ADMIN profile hides platform Admin and inactive memberships', async ({ page }) => {
  await fixture(page, { signedIn: true, initialRoute: '/v2/enterprise-home?accountId=team-one', accounts: [personal, { ...enterprise, role: 'ADMIN' }, { ...enterprise, id: 'suspended', name: 'Suspended Team', membershipStatus: 'SUSPENDED' }] });
  await openProfileWorkspaces(page);
  await expect(page.getByRole('menuitemradio')).toHaveCount(2);
  await expect(page.getByRole('menuitemradio', { name: 'Admin dashboard' })).toHaveCount(0);
  await expect(page.getByRole('menuitemradio', { name: 'Suspended Team' })).toHaveCount(0);
});

test('profile switching uses cached workspaces during an API outage', async ({ page }) => {
  const state = await fixture(page, { signedIn: true, initialRoute: '/dashboard' });
  await openProfileWorkspaces(page);
  state.failMe = true;
  await page.getByRole('menuitemradio', { name: 'Airabook Team' }).click();
  await expect(page).toHaveURL(/accountId=team-one$/);
  await expect(page.getByRole('navigation', { name: 'Enterprise navigation' })).toBeVisible();
  await expect(page.getByText('Retry workspace access', { exact: true })).toHaveCount(0);
  await expect(page.getByTestId('workspace-chooser')).toHaveCount(0);
  state.failMe = false;
});

test('profile switching shows the menu without a network round trip', async ({ page }) => {
  const state = await fixture(page, { signedIn: true, initialRoute: '/dashboard' });
  await expect(page.getByRole('button', { name: 'Open profile menu' })).toBeVisible();
  await expect.poll(() => state.calls.filter((call) => call === '/api/v1/me').length).toBeGreaterThan(0);
  const before = state.calls.filter((call) => call === '/api/v1/me').length;
  let release;
  state.meGate = new Promise((resolve) => { release = resolve; });
  try {
    await openProfileWorkspaces(page);
    await expect(page.getByText('Loading workspaces…', { exact: true })).toHaveCount(0);
    await page.getByRole('menuitemradio', { name: 'Airabook Team' }).click();
    await expect(page).toHaveURL(/accountId=team-one$/);
  } finally { release(); }
  await expect.poll(() => state.calls.filter((call) => call === '/api/v1/me').length).toBeGreaterThan(before);
  expect(state.crashes).toEqual([]);
});

test('profile menu recovers from a cold-cache API outage with in-menu retry', async ({ page }) => {
  const state = await fixture(page, { signedIn: true, initialRoute: '/dashboard', failMe: true });
  await page.getByRole('button', { name: 'Open profile menu' }).click();
  await page.getByRole('menuitem', { name: /Switch workspace/ }).click();
  await expect(page.getByRole('alert')).toContainText('Workspace service unavailable');
  state.failMe = false;
  await page.getByRole('menuitem', { name: 'Try again' }).click();
  await page.getByRole('menuitemradio', { name: 'Airabook Team' }).click();
  await expect(page).toHaveURL(/accountId=team-one$/);
  await expect(page.getByTestId('workspace-chooser')).toHaveCount(0);
});

test('revoked workspace access is caught by background revalidation after switching', async ({ page }) => {
  const state = await fixture(page, { signedIn: true, initialRoute: '/dashboard' });
  await openProfileWorkspaces(page);
  state.accounts = [personal];
  await page.getByRole('menuitemradio', { name: 'Airabook Team' }).click();
  // The cached switch is optimistic; the refreshed profile no longer includes the workspace.
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole('navigation', { name: 'Enterprise navigation' })).toHaveCount(0);
  await openProfileWorkspaces(page);
  await expect(page.getByRole('menuitemradio', { name: 'Airabook Team' })).toHaveCount(0);
});

test('a removed System Admin role is caught by background revalidation', async ({ page }) => {
  const state = await fixture(page, { signedIn: true, systemRole: 'SYSTEM_ADMIN', initialRoute: '/dashboard' });
  await openProfileWorkspaces(page);
  state.systemRole = 'USER';
  await page.getByRole('menuitemradio', { name: 'Admin dashboard' }).click();
  // AdminRoute sends the user back to the chooser once the refreshed role arrives.
  await expect(page.getByTestId('workspace-chooser')).toBeVisible();
  await expect(page.getByTestId('admin-shell')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Admin dashboard' })).toHaveCount(0);
});

test('selecting the current workspace preserves the Personal deep link', async ({ page }) => {
  await fixture(page, { signedIn: true, initialRoute: '/books?sort=recent#saved' });
  await openProfileWorkspaces(page);
  await page.getByRole('menuitemradio', { name: 'Personal account' }).click();
  await expect(page).toHaveURL(/\/books\?sort=recent#saved$/);
  await expect(page.getByRole('menu')).toHaveCount(0);
});

test('desktop profile submenu supports keyboard entry, selection, and Escape focus return', async ({ page }) => {
  await fixture(page, { signedIn: true, initialRoute: '/dashboard' });
  const trigger = page.getByRole('button', { name: 'Open profile menu' });
  await trigger.focus();
  await page.keyboard.press('Enter');
  const submenu = page.getByRole('menuitem', { name: /Switch workspace/ });
  await expect(submenu).toBeVisible();
  await submenu.focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('menuitemradio', { name: 'Airabook Team' })).toBeVisible();
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByRole('menuitemradio')).toHaveCount(0);
  await expect(submenu).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('menuitemradio', { name: 'Airabook Team' })).toBeVisible();
  await page.getByRole('menuitemradio', { name: 'Airabook Team' }).focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/accountId=team-one$/);
  const profileMenuTrigger = page.getByRole('button', { name: 'Open profile menu' });
  await profileMenuTrigger.click();
  await expect(page.getByRole('menu')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menu')).toHaveCount(0);
  await expect(profileMenuTrigger).toBeFocused();
});

test('an errored profile submenu still dismisses with Escape and can reopen', async ({ page }) => {
  const state = await fixture(page, { signedIn: true, initialRoute: '/dashboard', failMe: true });
  await page.getByRole('button', { name: 'Open profile menu' }).click();
  await page.getByRole('menuitem', { name: /Switch workspace/ }).click();
  await expect(page.getByRole('alert')).toContainText('Workspace service unavailable');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menu')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Open profile menu' })).toBeFocused();
  state.failMe = false;
  await openProfileWorkspaces(page);
  await expect(page.getByRole('menuitemradio', { name: 'Airabook Team' })).toBeVisible();
});

test('failed profile sign-out retains the session and supports retry', async ({ page }) => {
  await fixture(page, { signedIn: true, systemRole: 'SYSTEM_ADMIN', initialRoute: '/admin/enterprise-approvals' });
  await page.getByRole('button', { name: 'Open profile menu' }).click();
  await page.evaluate(() => { window.workspaceFixture.failLogout = true; });
  await page.getByRole('menuitem', { name: 'Sign out', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Sign out unavailable');
  await expect(page.getByTestId('admin-shell')).toBeVisible();
  await page.evaluate(() => { window.workspaceFixture.failLogout = false; });
  await page.getByRole('menuitem', { name: 'Sign out', exact: true }).click();
  await expect(page).toHaveURL(/\/v2\/personal-login$/);
});

for (const [mode, initialRoute] of [['Personal', '/dashboard'], ['Enterprise', '/v2/enterprise-home?accountId=team-one'], ['Admin', '/admin/enterprise-approvals']]) {
  test(`${mode} profile menu signs out and removes authenticated content`, async ({ page }) => {
    await fixture(page, { signedIn: true, systemRole: 'SYSTEM_ADMIN', initialRoute });
    await page.getByRole('button', { name: 'Open profile menu' }).click();
    await page.getByRole('menuitem', { name: 'Sign out', exact: true }).click();
    await expect(page).toHaveURL(/\/v2\/personal-login$/);
    await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Open profile menu' })).toHaveCount(0);
  });

  test(`${mode} mobile profile expands workspace choices within the viewport`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const state = await fixture(page, { signedIn: true, systemRole: 'SYSTEM_ADMIN', initialRoute });
    await openProfileWorkspaces(page);
    await expect(page.getByRole('menu')).toHaveCount(1);
    await expect(page.getByRole('menu')).toHaveCSS('border-radius', '9px');
    const menuBox = await page.getByRole('menu').boundingBox();
    expect(menuBox.x).toBeGreaterThanOrEqual(0);
    expect(menuBox.x + menuBox.width).toBeLessThanOrEqual(390);
    await page.screenshot({ path: `/tmp/airabook-${mode.toLowerCase()}-mobile-profile.png` });
    await page.getByRole('menuitemradio', { name: mode === 'Personal' ? 'Airabook Team' : 'Personal account' }).click();
    await expect(page).toHaveURL(mode === 'Personal' ? /accountId=team-one$/ : /\/dashboard$/);
    await expect(page.getByTestId('workspace-chooser')).toHaveCount(0);
    expect(state.crashes).toEqual([]);
  });
}

for (const mobile of [false, true]) {
  test(`Enterprise request status appears in the ${mobile ? 'mobile' : 'desktop'} notification bell`, async ({ page }) => {
    if (mobile) await page.setViewportSize({ width: 390, height: 844 });
    const state = await fixture(page, {
      signedIn: true, initialRoute: '/dashboard', realDashboard: true,
      onboardingRequests: [{ id: 'request-one', proposedAccountName: 'SK Travels', status: 'APPROVED' }],
      notificationPreview: { notifications: [{ id: 'book-invite', inviteId: 'invite-one', ownerName: 'Alex', bookTitle: 'Shared Stories' }] },
    });
    await expect(page.getByRole('heading', { name: 'What do you want to create?' })).toBeVisible();
    await expect.poll(() => state.calls.filter((path) => path.endsWith('/enterpriseOnboardingRequest/mine')).length).toBe(1);
    await expect(page.getByText('SK Travels: approved')).toHaveCount(0);
    const bell = page.getByRole('button', { name: 'Notifications', exact: true }).filter({ visible: true });
    await expect(bell).toHaveText('1');
    await bell.click();
    await expect(page.getByText('SK Travels: approved')).toBeVisible();
    await expect(page.getByText('Shared Stories', { exact: true })).toBeVisible();
    await bell.click();
    await expect(page.getByText('SK Travels: approved')).toHaveCount(0);
    await bell.click();
    await page.getByRole('link', { name: 'View request status' }).click();
    await expect(page).toHaveURL(/\/v2\/workspaces$/);
    expect(state.crashes).toEqual([]);
  });
}

test('the first click outside the desktop notifications panel only closes it', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const state = await fixture(page, { signedIn: true, initialRoute: '/dashboard', notificationPreview: { notifications: [] } });
  const panel = page.getByText('No notifications yet');
  const books = page.locator('aside').getByRole('link', { name: 'Books', exact: true });
  await page.getByRole('button', { name: 'Notifications', exact: true }).click();
  await expect(panel).toBeVisible();
  const box = await books.boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(panel).toHaveCount(0);
  await expect(page).toHaveURL(/\/dashboard$/);
  await books.click();
  await expect(page).toHaveURL(/\/books$/);
  expect(state.crashes).toEqual([]);
});

for (const mobile of [false, true]) {
  test(`Deleting an enterprise notification persists on ${mobile ? 'mobile' : 'desktop'} without affecting other users`, async ({ page }) => {
    if (mobile) await page.setViewportSize({ width: 390, height: 844 });
    const requests = [{ id: 'delete-request', proposedAccountName: 'Dismissed Team', status: 'APPROVED' }];
    const state = await fixture(page, {
      signedIn: true, initialRoute: '/dashboard', onboardingRequests: requests,
      notificationPreview: { notifications: [] },
    });
    const bell = page.getByRole('button', { name: 'Notifications', exact: true }).filter({ visible: true });
    await expect(bell).toHaveText('1');
    await bell.click();
    const remove = page.getByRole('button', { name: 'Delete enterprise request notification' });
    if (!mobile) {
      await expect(remove).toHaveCSS('opacity', '0');
      await page.getByText('Dismissed Team: approved').hover();
      await expect(remove).toHaveCSS('opacity', '1');
    }
    await remove.click();
    await expect(page.getByText('Dismissed Team: approved')).toHaveCount(0);
    await expect(bell).toHaveText('');
    await page.reload();
    await bell.click();
    await expect(page.getByText('No notifications', { exact: false }).filter({ visible: true })).toBeVisible();
    await expect(page.getByRole('link', { name: 'View request status' })).toHaveCount(0);
    await page.evaluate(() => window.fixtureSwitchUser('another-user'));
    await expect(bell).toHaveText('1');
    await bell.click();
    await expect(page.getByText('Dismissed Team: approved')).toBeVisible();
    expect(state.crashes).toEqual([]);
  });
}

const receivedInvitation = { invitationId: 'invite-one', accountName: 'Inviting Team', role: 'MEMBER' };
const receivedPath = '/api/v1/enterprise/invitations';

test('workspace hub reuses session queries and shares requests with the notification', async ({ page }) => {
  const state = await fixture(page, { signedIn: true, accounts: [personal], initialRoute: '/v2/workspaces',
    onboardingRequests: [{ id: 'request-one', proposedAccountName: 'Requested Team', requestedSlug: 'requested', status: 'SUBMITTED' }],
    receivedInvitations: [receivedInvitation],
  });
  await expect(page.getByText('Inviting Team', { exact: true })).toBeVisible();
  await expect(page.getByText('Requested Team', { exact: true }).last()).toBeVisible();
  const reads = state.calls.filter((path) => path === receivedPath || path.includes('enterpriseOnboarding') || path === '/api/v1/me');
  await page.getByRole('link', { name: '← Dashboard' }).click();
  await page.locator('aside').getByRole('link', { name: 'Invitations & requests' }).click();
  await expect(page.getByText('Inviting Team', { exact: true })).toBeVisible();
  expect(state.calls.filter((path) => reads.includes(path))).toEqual(reads);
  expect(reads.filter((path) => path.includes('enterpriseOnboarding'))).toHaveLength(1);
  expect(state.crashes).toEqual([]);
});

for (const action of ['Accept', 'Decline']) {
  test(`workspace hub ${action} refreshes invitations and workspace access without hiding content`, async ({ page }) => {
    const state = await fixture(page, { signedIn: true, accounts: [personal], initialRoute: '/v2/workspaces', receivedInvitations: [receivedInvitation] });
    await expect(page.getByText('Inviting Team', { exact: true })).toBeVisible();
    let release;
    state.responseGate = new Promise((resolve) => { release = resolve; });
    await page.getByRole('button', { name: action, exact: true }).click();
    await expect(page.getByRole('button', { name: 'Accept', exact: true })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Decline', exact: true })).toBeDisabled();
    await expect(page.getByText('My Personal Workspace', { exact: true })).toBeVisible();
    release();
    await expect(page.getByText('No pending workspace invitations.')).toBeVisible();
    if (action === 'Accept') await expect(page.locator('article').getByText('Airabook Team', { exact: true })).toBeVisible();
    expect(state.calls.filter((path) => path.endsWith('/' + action.toLowerCase()))).toHaveLength(1);
    expect(state.calls.filter((path) => path === receivedPath)).toHaveLength(2);
    expect(state.calls.filter((path) => path === '/api/v1/me')).toHaveLength(2);
    expect(state.crashes).toEqual([]);
  });
}

test('workspace hub failed invitations can retry while other sections remain usable', async ({ page }) => {
  const state = await fixture(page, { signedIn: true, accounts: [personal], initialRoute: '/v2/workspaces', receivedStatus: 503 });
  await expect(page.getByRole('alert')).toContainText('Unable to load received invitations');
  await expect(page.getByText('No pending workspace invitations.')).toHaveCount(0);
  await expect(page.getByText('My Personal Workspace', { exact: true })).toBeVisible();
  state.receivedStatus = 200;
  state.receivedInvitations = [receivedInvitation];
  await page.getByRole('button', { name: 'Retry', exact: true }).click();
  await expect(page.getByText('Inviting Team', { exact: true })).toBeVisible();
  expect(state.crashes).toEqual([]);
});

for (const status of [409, 503]) {
  test(`workspace hub invitation HTTP ${status} preserves retryable actions`, async ({ page }) => {
    const state = await fixture(page, { signedIn: true, accounts: [personal], initialRoute: '/v2/workspaces', receivedInvitations: [receivedInvitation] });
    await expect(page.getByText('Inviting Team', { exact: true })).toBeVisible();
    state.responseStatus = status;
    if (status === 409) state.receivedInvitations = [];
    await page.getByRole('button', { name: 'Accept', exact: true }).click();
    if (status === 409) await expect(page.getByText('No pending workspace invitations.')).toBeVisible();
    else {
      await expect(page.getByRole('button', { name: 'Accept', exact: true })).toBeEnabled();
      state.responseStatus = null;
      await page.getByRole('button', { name: 'Decline', exact: true }).click();
      await expect(page.getByText('No pending workspace invitations.')).toBeVisible();
    }
    expect(state.crashes).toEqual([]);
  });
}

for (const receivedStatus of [200, 503, 403]) {
  test(`workspace hub stale refresh HTTP ${receivedStatus} handles cached invitations`, async ({ page }) => {
    await page.clock.install();
    const state = await fixture(page, { signedIn: true, accounts: [personal], initialRoute: '/v2/workspaces', receivedInvitations: [receivedInvitation] });
    await expect(page.getByText('Inviting Team', { exact: true })).toBeVisible();
    await page.getByRole('link', { name: '← Dashboard' }).click();
    state.receivedStatus = receivedStatus;
    state.receivedInvitations = [{ ...receivedInvitation, accountName: 'Updated Invitation' }];
    let release;
    state.receivedGate = new Promise((resolve) => { release = resolve; });
    await page.clock.fastForward(61_000);
    await page.locator('aside').getByRole('link', { name: 'Invitations & requests' }).click();
    try {
      await expect(page.getByText('Inviting Team', { exact: true })).toBeVisible();
      await expect(page.getByText('Loading workspace access…', { exact: true })).toHaveCount(0);
      await expect.poll(() => state.calls.filter((path) => path === receivedPath).length).toBe(2);
    } finally { release(); }
    if (receivedStatus === 200) await expect(page.getByText('Updated Invitation', { exact: true })).toBeVisible();
    else {
      await expect(page.getByRole('alert')).toContainText('Unable to load received invitations');
      await expect(page.getByText('Inviting Team', { exact: true })).toHaveCount(receivedStatus === 403 ? 0 : 1);
    }
    expect(state.crashes).toEqual([]);
  });
}

test('workspace hub clears received invitation cache on identity change', async ({ page }) => {
  const state = await fixture(page, { signedIn: true, accounts: [personal], initialRoute: '/v2/workspaces', receivedInvitations: [receivedInvitation] });
  await expect(page.getByText('Inviting Team', { exact: true })).toBeVisible();
  state.receivedInvitations = [];
  await page.evaluate(() => window.fixtureSwitchUser('another-user'));
  await expect(page.getByText('No pending workspace invitations.')).toBeVisible();
  await expect(page.getByText('Inviting Team', { exact: true })).toHaveCount(0);
  expect(state.calls.filter((path) => path === receivedPath)).toHaveLength(2);
  expect(state.crashes).toEqual([]);
});

test('a workspace request that fails keeps the form and explains why', async ({ page }) => {
  const state = await fixture(page, { signedIn: true, accounts: [personal], initialRoute: '/v2/enterprise-signup' });
  const send = page.getByRole('button', { name: 'Submit for System Administrator approval' });
  await expect(page.getByRole('link', { name: 'Open workspaces' })).toHaveAttribute('href', '/v2/workspaces');
  await send.click();
  await expect(page.getByLabel('Enterprise name', { exact: true })).toBeFocused();
  for (const [label, value] of [['Enterprise name', 'Example Business'], ['Requested workspace URL', 'Not Allowed'], ['Enterprise website', 'https://example.test'], ['Contact person', 'Test Contact'],
    ['Phone number', '+9779800000000'], ['Contact email', 'contact@example.test'], ['How will your organization use Airabook?', 'We plan to collaborate on storybooks.']]) await page.getByLabel(label, { exact: true }).fill(value);
  await page.getByLabel('Country', { exact: true }).selectOption('Nepal');
  await page.getByRole('checkbox').check();
  await send.click();
  await expect(page.getByLabel('Requested workspace URL', { exact: true })).toBeFocused();
  await page.getByLabel('Requested workspace URL', { exact: true }).fill('example-business');
  let status = 409;
  await page.route(/\/enterpriseOnboardingRequest$/, (route) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify({ message: 'Try later' }) }));
  await send.click();
  await expect(page.getByRole('alert')).toHaveText('That workspace URL is already in use. Choose another one.');
  await page.getByLabel('Requested workspace URL', { exact: true }).fill('example-two');
  await expect(page.getByRole('alert')).toHaveCount(0);
  status = 500;
  await send.click();
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.getByLabel('Enterprise name', { exact: true })).toHaveValue('Example Business');
  await expect(send).toBeEnabled();
  expect(state.crashes).toEqual([]);
});

for (const [status, title, text] of [
  ['UNDER_REVIEW', 'Your Enterprise request is being reviewed', 'being reviewed by a System Administrator'],
  ['VERIFIED', 'Your Enterprise request is awaiting a decision', 'verified and awaiting a final decision'],
  ['APPROVED', 'Your Enterprise workspace is ready', 'You can open it from your workspace hub.'],
  ['DECLINED', 'Your Enterprise request was declined', 'Please add your registration number.'],
  ['CANCELLED', 'Your Enterprise request was cancelled', 'cancelled'],
]) {
  test(`a workspace request that is ${status} says so on its status page`, async ({ page }) => {
    const state = await fixture(page, { signedIn: true, accounts: [personal], initialRoute: '/dashboard' });
    await page.route(/\/enterpriseOnboardingRequest\/mine/, (route) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({
      items: [{ id: 'request-one', status, requestedSlug: 'example-business', proposedAccountName: 'Example Business', decisionReason: status === 'DECLINED' ? 'Please add your registration number.' : null }],
      page: { number: 0, size: 20, totalItems: 1, totalPages: 1 },
    }) }));
    await page.evaluate(() => { window.history.pushState({}, '', '/v2/enterprise-request-pending'); window.dispatchEvent(new PopStateEvent('popstate')); });
    await expect(page.getByRole('heading', { name: title })).toBeVisible();
    await expect(page.getByRole('main').last()).toContainText('example-business.airabook.com');
    await expect(page.getByRole('main').last()).toContainText(text);
    await expect(page.getByRole('main').last().getByRole('link', { name: 'Dashboard', exact: true })).toHaveAttribute('href', '/dashboard');
    await page.getByRole('button', { name: 'Open workspace hub' }).click();
    await expect(page).toHaveURL(/\/v2\/workspaces$/);
    expect(state.crashes).toEqual([]);
  });
}
