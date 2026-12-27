import { test, expect } from '@playwright/test';

const requestId = '00000000-0000-0000-0000-000000000001';
async function fixture(page, { required = true, historyError = false, request = {} } = {}) {
  const state = {
    request: { id: requestId, proposedAccountName: 'Example Business', requestedSlug: 'example-business', status: 'SUBMITTED',
      requesterDisplayName: 'Requester', requesterEmail: 'requester@example.test', contactPersonName: 'Contact',
      contactEmail: 'contact@example.test', country: 'Nepal', website: 'https://example.test', submittedAt: '2026-10-03T12:00:00', ...request },
    history: [], calls: [], historyError,
  };
  await page.route('**/src/lib/firebase.js*', (route) => route.fulfill({ contentType: 'text/javascript',
    body: `export const auth = {currentUser: {getIdToken: async () => 'fixture-token'}};` }));
  await page.route('**/api/v1/**', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname;
    const reply = (data, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) });
    state.calls.push({ path, method: req.method(), body: req.postDataJSON() });
    if (path.endsWith('/verifications')) {
      if (req.method() === 'GET') return state.historyError ? reply({ message: 'Verification history unavailable' }, 500)
        : reply({ requiredForApproval: required, items: state.history });
      const input = req.postDataJSON();
      state.history.unshift({ id: String(state.history.length + 1), requestId, ...input, createdAt: '2026-10-03T12:00:00' });
      state.request.status = input.outcome === 'PASSED' ? 'VERIFIED' : 'UNDER_REVIEW';
      return reply(state.history[0], 201);
    }
    if (path.endsWith('/approve')) { state.request.status = 'APPROVED'; return reply({ request: state.request }); }
    if (path === '/api/v1/admin/enterpriseOnboardingRequest') {
      const items = !url.searchParams.get('status') || url.searchParams.get('status') === state.request.status ? [state.request] : [];
      return reply({ items, page: { number: 0, size: 20, totalItems: items.length, totalPages: items.length ? 1 : 0 } });
    }
    if (path === `/api/v1/admin/enterpriseOnboardingRequest/${requestId}`) return reply(state.request);
    return reply({ message: 'Unhandled fixture endpoint' }, 500);
  });
  await page.goto('/e2e/fixtures/enterpriseOperations.html');
  if (request.status && request.status !== 'SUBMITTED') {
    await page.getByRole('combobox', { name: 'Status', exact: true }).selectOption('');
  }
  await expect(page.getByRole('row', { name: /Example Business/ })).toBeVisible();
  return state;
}

for (const viewport of [{ width: 1280, height: 900 }, { width: 390, height: 844 }]) {
  test(`request details wrap long unbroken text without horizontal scrolling at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const description = `${'a'.repeat(1800)}\nA second paragraph stays on its own line.`;
    const notes = 'Approved: ' + 'b'.repeat(1800);
    await fixture(page, { required: false, request: {
      status: 'APPROVED', businessDescription: description, decisionReason: notes,
      contactPersonName: 'Contact'.repeat(20), requestedSlug: 'workspace'.repeat(11),
    } });
    await page.getByRole('button', { name: 'View', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toHaveCSS('border-radius', '24px');
    const overview = dialog.getByText(description, { exact: true });
    await expect(overview).toBeVisible();
    await expect(dialog.getByText(notes, { exact: true })).toBeVisible();
    await expect.poll(() => dialog.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1);
    const layout = await overview.evaluate((element) => ({
      height: element.getBoundingClientRect().height,
      lineHeight: parseFloat(getComputedStyle(element).lineHeight),
      text: element.textContent,
    }));
    expect(layout.height).toBeGreaterThan(layout.lineHeight * 2);
    expect(layout.text).toBe(description);
    await dialog.screenshot({ path: `/tmp/airabook-request-details-wrapped-${viewport.width}.png` });
  });
}

test('required verification gates approval and a passed review unlocks it', async ({ page }) => {
  const state = await fixture(page);
  await page.getByRole('button', { name: 'Review', exact: true }).click();
  await expect(page.getByText('A passed verification is required before approval.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Approve Enterprise' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Approve Enterprise' })).toHaveCSS('border-radius', '7px');
  await expect(page.getByLabel('Verification outcome')).toHaveCSS('border-radius', '7px');
  await page.getByRole('button', { name: 'Record verification' }).click();
  await expect(page.getByRole('button', { name: 'Approve Enterprise' })).toBeEnabled();
  expect(state.calls.find((call) => call.path.endsWith('/verifications') && call.method === 'POST').body)
    .toEqual({ outcome: 'PASSED', reasonCode: 'MANUAL_REVIEW_COMPLETED' });
  await page.getByRole('button', { name: 'Approve Enterprise' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(state.request.status).toBe('APPROVED');
});

test('failed verification retains the approval gate', async ({ page }) => {
  const state = await fixture(page);
  await page.getByRole('button', { name: 'Review', exact: true }).click();
  await page.getByLabel('Verification outcome').selectOption('FAILED');
  await expect(page.getByLabel('Verification reason')).toHaveValue('INSUFFICIENT_INFORMATION');
  await page.getByRole('button', { name: 'Record verification' }).click();
  await expect(page.getByText(/Failed · Insufficient Information/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Approve Enterprise' })).toBeDisabled();
  expect(state.request.status).toBe('UNDER_REVIEW');
});

test('optional policy allows approval without a verification', async ({ page }) => {
  await fixture(page, { required: false });
  await page.getByRole('button', { name: 'Review', exact: true }).click();
  await expect(page.getByText('Verification is optional under the current review policy.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Approve Enterprise' })).toBeEnabled();
});

test('failed verification-history load cannot silently bypass required policy', async ({ page }) => {
  const state = await fixture(page, { historyError: true });
  await page.getByRole('button', { name: 'Review', exact: true }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Approve Enterprise' })).toBeDisabled();
  state.historyError = false;
  await page.getByRole('button', { name: 'Reload details' }).click();
  await expect(page.getByLabel('Verification outcome')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Approve Enterprise' })).toBeDisabled();
});

test('history refresh failure after saving cannot leave a stale approval gate', async ({ page }) => {
  const state = await fixture(page);
  await page.getByRole('button', { name: 'Review', exact: true }).click();
  await page.getByRole('button', { name: 'Record verification' }).click();
  await expect(page.getByRole('button', { name: 'Approve Enterprise' })).toBeEnabled();
  await page.getByLabel('Verification outcome').selectOption('FAILED');
  state.historyError = true;
  await page.getByRole('button', { name: 'Record verification' }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Approve Enterprise' })).toBeDisabled();
  state.historyError = false;
  await page.getByRole('button', { name: 'Reload details' }).click();
  await expect(page.getByText(/Failed · Insufficient Information/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Approve Enterprise' })).toBeDisabled();
});

// The review queue around the dialog: filters, pages, loading, empty and failed lists, and both decisions.
const request = (number, extra = {}) => ({ id: `request-${number}`, proposedAccountName: `Business ${number}`, requestedSlug: `business-${number}`,
  status: 'SUBMITTED', requesterDisplayName: `Requester ${number}`, requesterEmail: `requester${number}@example.test`, contactPersonName: 'Contact',
  contactEmail: 'contact@example.test', country: 'Nepal', website: 'https://example.test', submittedAt: '2026-10-03T12:00:00', ...extra });

async function queue(page, { requests = [], required = false } = {}) {
  const state = { requests, lists: [], decisions: [], listStatus: 200, decisionStatus: 200, gate: null };
  await page.route('**/src/lib/firebase.js*', (route) => route.fulfill({ contentType: 'text/javascript',
    body: `export const auth = {currentUser: {getIdToken: async () => 'fixture-token'}};` }));
  await page.route('**/api/v1/**', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const reply = (data, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) });
    const [, id, action] = url.pathname.match(/enterpriseOnboardingRequest\/([^/]+)(?:\/(\w+))?$/) || [];
    if (!id) {
      const query = Object.fromEntries(url.searchParams);
      state.lists.push(query);
      if (state.gate) await state.gate;
      if (state.listStatus !== 200) return reply({ message: 'Queue service unavailable' }, state.listStatus);
      const size = Number(query.size);
      const matches = state.requests.filter((item) => !query.status || item.status === query.status);
      return reply({ items: matches.slice(query.page * size, (Number(query.page) + 1) * size),
        page: { number: Number(query.page), size, totalItems: matches.length, totalPages: Math.ceil(matches.length / size) } });
    }
    const item = state.requests.find((entry) => entry.id === id);
    if (action === 'verifications') return reply({ requiredForApproval: required, items: [] });
    if (action === 'approve' || action === 'decline') {
      state.decisions.push({ id, action, body: req.postDataJSON() });
      if (state.decisionStatus !== 200) return reply({ message: 'That name is already taken' }, state.decisionStatus);
      item.status = action === 'approve' ? 'APPROVED' : 'DECLINED';
      return reply({ request: item });
    }
    return reply(item);
  });
  await page.goto('/e2e/fixtures/enterpriseOperations.html');
  return state;
}

test('the queue filters by the count cards and the status list, and pages through requests', async ({ page }) => {
  const state = await queue(page, { requests: [
    ...Array.from({ length: 23 }, (_, index) => request(index + 1)),
    request(50, { status: 'VERIFIED' }), request(51, { status: 'DECLINED' }),
  ] });
  const counts = page.getByRole('region', { name: 'Requests awaiting review' });
  await expect(counts.getByRole('button', { name: /Submitted/ })).toContainText('23');
  await expect(counts.getByRole('button', { name: /Submitted/ })).toHaveAttribute('aria-pressed', 'true');
  await expect(counts.getByRole('button', { name: /Under review/ })).toContainText('0');
  await expect(page.getByText('23 submitted')).toBeVisible();
  await expect(page.getByText('24 ready for a decision')).toBeVisible();
  await expect(page.getByText('Page 1 of 2 · 23 requests')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Previous' })).toBeDisabled();
  const first = page.getByRole('row', { name: /Business 1 / });
  for (const text of ['business-1.airabook.com', 'Nepal', 'Requester 1', 'requester1@example.test', 'Submitted']) await expect(first).toContainText(text);

  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.getByText('Page 2 of 2 · 23 requests')).toBeVisible();
  await expect(page.getByRole('row', { name: /Business 23/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Next' })).toBeDisabled();
  expect(state.lists.filter((query) => query.size === '20').at(-1)).toEqual({ page: '1', size: '20', sort: 'submittedAt,desc', status: 'SUBMITTED' });

  await counts.getByRole('button', { name: /Verified/ }).click();
  await expect(page.getByRole('row', { name: /Business 50/ })).toBeVisible();
  await expect(page.getByText('Page 1 of 1 · 1 requests')).toBeVisible();
  const status = page.getByRole('combobox', { name: 'Status', exact: true });
  await expect(status).toHaveValue('VERIFIED');
  await status.selectOption('DECLINED');
  await page.getByRole('row', { name: /Business 51/ }).getByRole('button', { name: 'View', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText('This request already has a final decision and cannot be changed.')).toBeVisible();
  await expect(dialog.getByRole('button', { name: /Approve|Decline|Record/ })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await status.selectOption('CANCELLED');
  await expect(page.getByText('No cancelled requests')).toBeVisible();
  await expect(page.getByText('No results')).toBeVisible();
});

test('the queue shows that it is loading, and a failed load can be tried again', async ({ page }) => {
  const state = await queue(page, { requests: [request(1)] });
  await expect(page.getByRole('row', { name: /Business 1/ })).toBeVisible();
  let release;
  state.gate = new Promise((resolve) => { release = resolve; });
  await page.getByRole('button', { name: 'Refresh queue' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Loading request queue' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Refresh queue' })).toBeDisabled();
  state.listStatus = 503;
  release();
  state.gate = null;
  await expect(page.getByRole('alert')).toContainText('Queue service unavailable');
  await expect(page.getByText('Queue unavailable')).toBeVisible();
  await expect(page.getByText(/No submitted requests/)).toHaveCount(0);
  state.listStatus = 200;
  await page.getByRole('button', { name: 'Retry' }).click();
  await expect(page.getByRole('row', { name: /Business 1/ })).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('declining needs a second step and a reason, and can be backed out of', async ({ page }) => {
  const state = await queue(page, { requests: [request(1)] });
  await page.getByRole('button', { name: 'Review', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Decline request' }).click();
  await expect(dialog.getByText('This reason will be visible to the requester.')).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Approve Enterprise' })).toHaveCount(0);
  const confirm = dialog.getByRole('button', { name: 'Confirm decline' });
  await expect(confirm).toBeDisabled();
  await dialog.getByLabel('Reason for declining').fill(' no ');
  await expect(confirm).toBeDisabled();
  await dialog.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(dialog.getByRole('button', { name: 'Approve Enterprise' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Decline request' }).click();
  await dialog.getByRole('button', { name: 'Cancel decline' }).click();
  expect(state.decisions).toEqual([]);

  await dialog.getByRole('button', { name: 'Decline request' }).click();
  await dialog.getByLabel('Reason for declining').fill('  The website is offline.  ');
  await confirm.click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText('Enterprise request declined', { exact: true })).toBeVisible();
  await expect(page.getByText('No submitted requests')).toBeVisible();
  expect(state.decisions).toEqual([{ id: 'request-1', action: 'decline', body: { reason: 'The website is offline.' } }]);
});

test('approving sends the note, and a refusal keeps the request open', async ({ page }) => {
  const state = await queue(page, { requests: [request(1)] });
  await page.getByRole('button', { name: 'Review', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Approval note').fill(' Checked by phone ');
  state.decisionStatus = 409;
  await dialog.getByRole('button', { name: 'Approve Enterprise' }).click();
  await expect(dialog.getByRole('alert')).toContainText('That name is already taken');
  await expect(dialog.getByLabel('Approval note')).toHaveValue(' Checked by phone ');
  state.decisionStatus = 200;
  await dialog.getByRole('button', { name: 'Approve Enterprise' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText('Business 1 is now an active workspace.', { exact: true })).toBeVisible();
  expect(state.decisions.at(-1)).toEqual({ id: 'request-1', action: 'approve', body: { notes: 'Checked by phone' } });
});

test('request details show the contact, the website link and the organization overview', async ({ page }) => {
  await queue(page, { requests: [request(1, { phone: '+977 1 555 0100', businessDescription: 'A small press.' })] });
  await page.getByRole('button', { name: 'Review', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Business 1' });
  for (const text of ['Requester 1', 'requester1@example.test', 'Contact', 'contact@example.test', 'Phone +977 1 555 0100', 'A small press.']) {
    await expect(dialog.getByText(text, { exact: true })).toBeVisible();
  }
  await expect(dialog.getByRole('link', { name: 'Organization website' })).toHaveAttribute('href', 'https://example.test');
  await expect(dialog.getByRole('link', { name: 'Organization website' })).toHaveAttribute('target', '_blank');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
});

test('the queue fits a phone without sideways page scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await queue(page, { requests: [request(1, { requestedSlug: 'a-rather-long-workspace-address-for-a-business' }), request(2)] });
  await expect(page.getByText('Business 1', { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  // Each request shows its status and its button without scrolling the list sideways.
  const row = page.getByRole('row', { name: /Business 1/ });
  for (const part of [row.getByText('Submitted', { exact: true }).last(), row.getByRole('button', { name: 'Review' })]) {
    const box = await part.boundingBox();
    expect(box.x + box.width).toBeLessThanOrEqual(390);
  }
});
