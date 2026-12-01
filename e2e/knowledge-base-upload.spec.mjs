import { expect, test } from '@playwright/test';
import { knowledgeFilesFixture } from './helpers/knowledge-files.mjs';

const accountId = 'd924b725-e6b2-4b5b-8ef0-5b0677ffe9be';
const groupId = '858b9419-5d72-45cb-add8-02b3922b8565';

test('Firebase emulator user can upload and reopen a saved Knowledge Base document', async ({ page }) => {
  const { PLAYWRIGHT_EMAIL: email, PLAYWRIGHT_PASSWORD: password, PLAYWRIGHT_USE_EMULATOR: emulator } = process.env;
  test.skip(emulator !== 'true' || !email || !password, 'Uses the seeded Firebase emulator sign-in.');

  const api = knowledgeFilesFixture({ seed: false });
  api.listStatus = 503;
  await page.route('**/api/v1/me', (route) => route.fulfill({ json: {
    user: { id: 'smoke-user', status: 'ACTIVE', systemRole: 'USER' },
    accounts: [{ id: accountId, type: 'ENTERPRISE', name: 'QA Enterprise', role: 'OWNER',
      accountStatus: 'ACTIVE', membershipStatus: 'ACTIVE' }],
  } }));
  await page.route('**/api/v1/enterpriseOnboardingRequest/mine**', (route) => route.fulfill({ json: { items: [] } }));
  await page.route(new RegExp(`/api/v1/accounts/${accountId}/knowledge-groups\\?`), (route) => route.fulfill({ json: {
    items: [{ id: groupId, name: 'Runbooks', createdAt: '2026-11-14T12:00:00Z' }],
    page: { number: 1, size: 100, totalItems: 1, totalPages: 1 },
  } }));
  await page.route(`**/api/v1/accounts/${accountId}/knowledge-groups/${groupId}/deletion`, (route) => route.fulfill({
    status: 404, json: { message: 'No knowledge group deletion was found for this group' },
  }));
  await page.route(new RegExp(`/api/v1/accounts/${accountId}/(?:upload|files)(?:[/?]|$)`), (route) => api.route(route));

  await page.goto('/login');
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.waitForURL('**/v2/chooseWorkspace');
  await page.goto(`/v2/enterprise-home/knowledge-base?accountId=${accountId}&collectionId=${groupId}`);
  await expect(page.getByRole('alert').filter({ hasText: 'Unable to load documents' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'No documents yet', exact: true })).toHaveCount(0);
  api.listStatus = 0;
  await page.getByRole('button', { name: 'Retry documents', exact: true }).click();
  await page.getByRole('button', { name: 'Add documents', exact: true }).click();
  const upload = page.getByRole('dialog', { name: 'Upload files' });
  await upload.getByLabel('Choose upload files').setInputFiles({
    name: 'On-call runbook.md', mimeType: 'text/markdown', buffer: Buffer.from('# On-call checklist'),
  });
  await upload.getByRole('button', { name: 'Add files', exact: true }).click();
  await expect(upload.getByRole('status')).toHaveText('1 file uploaded.');
  await upload.getByRole('button', { name: 'Done', exact: true }).click();
  expect(api.uploads).toHaveLength(1);
  expect(api.uploads[0]).toMatchObject({ accountId, groupId, scope: 'library' });

  await page.reload();
  await page.getByRole('button', { name: 'View details for On-call runbook.md', exact: true }).click();
  const preview = page.getByRole('dialog', { name: 'On-call runbook.md' });
  await expect(preview.getByRole('heading', { name: 'On-call checklist' })).toBeVisible();
  const contentRead = api.reads.find(({ fileId }) => fileId === 'upload-1');
  for (const { auth } of [api.uploads[0], contentRead]) {
    expect(auth).toMatch(/^Bearer /);
    const claims = JSON.parse(Buffer.from(auth.split('.')[1], 'base64url').toString());
    expect(claims.aud).toBe('demo-project');
  }
});
