import { test, expect } from '@playwright/test';

const ANN = '00000000-0000-0000-0000-00000000000a';
const row = (name, costUsd, actions, extra = {}) => ({ name, costUsd, actions, inputTokens: 0, outputTokens: 0,
  estimatedActions: 0, unpricedActions: 0, creditsCharged: 0, ...extra });

function report(url) {
  const from = url.searchParams.get('from');
  const only = url.searchParams.get('accountId');
  const days = [];
  for (let day = new Date(`${from}T00:00:00Z`); day.toISOString().slice(0, 10) <= url.searchParams.get('to'); day.setUTCDate(day.getUTCDate() + 1)) {
    const n = days.length;
    days.push({ day: day.toISOString().slice(0, 10), aiCostUsd: [0.2, 0.9, 0, 1.6, 0.5][n % 5], storageCostUsd: 0.08, actions: (n % 5) * 3 });
  }
  const accounts = [
    { accountId: ANN, name: "Ann's workspace", type: 'PERSONAL', ownerEmail: 'ann@example.test', aiCostUsd: 14.2, storageCostUsd: 1.1,
      actions: 320, inputTokens: 2400000, outputTokens: 310000, creditsCharged: 5400, storedBytes: 48 * 2 ** 30 },
    { accountId: '00000000-0000-0000-0000-00000000000b', name: 'Example Travel', type: 'ENTERPRISE', ownerEmail: null, aiCostUsd: 4.31,
      storageCostUsd: 0.02, actions: 890, inputTokens: 1200000, outputTokens: 90000, creditsCharged: 0, storedBytes: 3 * 2 ** 30 },
    { accountId: null, name: null, type: null, ownerEmail: null, aiCostUsd: 0.0021, storageCostUsd: 0, actions: 2, inputTokens: 700,
      outputTokens: 90, creditsCharged: 2, storedBytes: 0 },
  ].filter((account) => !only || account.accountId === only);
  return {
    from, to: url.searchParams.get('to'), days, accounts,
    totals: { costUsd: 19.6321, aiCostUsd: 18.5121, storageCostUsd: 1.12, actions: 1212, inputTokens: 3600700, outputTokens: 400090,
      estimatedActions: 300, unpricedActions: 4, creditsCharged: 5402, storedBytes: 51 * 2 ** 30 },
    features: [row('video_generation', 9.6, 12), row('chat', 5.3, 310, { inputTokens: 1500000, outputTokens: 155000 }),
      row('website_agent', 3.4, 880, { inputTokens: 1100000, outputTokens: 80000 }), row('page_narration', 0.21, 9)],
    models: [row('veo-3.1-fast', 9.6, 12), row('gpt-4o', 5.3, 310, { inputTokens: 1500000, outputTokens: 155000 }),
      row('brand-new-model', 0, 4, { unpricedActions: 4, inputTokens: 900 })],
    pricesMissing: ['brand-new-model'],
  };
}

async function open(page, { status = 200 } = {}) {
  const state = { calls: [], status };
  await page.route('**/src/lib/firebase.js*', (route) => route.fulfill({ contentType: 'text/javascript',
    body: `export const auth = {currentUser: {getIdToken: async () => 'fixture-token'}};` }));
  await page.route('**/api/v1/admin/usage*', (route) => {
    const url = new URL(route.request().url());
    state.calls.push(Object.fromEntries(url.searchParams));
    return route.fulfill({ status: state.status, contentType: 'application/json',
      body: JSON.stringify(state.status === 200 ? report(url) : { message: 'no' }) });
  });
  await page.goto('/e2e/fixtures/usageCosts.html');
  return state;
}

test('shows cost by account, feature, model and day', async ({ page }) => {
  await open(page);
  await expect(page.getByText('$19.63', { exact: true })).toBeVisible();
  await expect(page.getByText('51.0 GB stored')).toBeVisible();
  await expect(page.getByText(/no price for brand-new-model/)).toBeVisible();
  await expect(page.getByTestId('usage-models').getByText('No price')).toBeVisible();
  await expect(page.getByTestId('usage-features').getByText('Website chatbot')).toBeVisible();
  await expect(page.getByTestId('usage-accounts').getByRole('row', { name: /No account/ })).toContainText('$0.0021');
  const columns = page.getByTestId('daily-cost-chart').getByRole('button');
  await expect(columns).toHaveCount(30);
  await columns.nth(3).hover();
  await expect(page.getByTestId('daily-cost-chart').getByRole('status')).toContainText('$1.60');
});

test('an account opens on its own and the period can change', async ({ page }) => {
  const state = await open(page);
  await page.getByRole('button', { name: "Ann's workspace" }).click();
  await expect(page.getByTestId('usage-account-filter')).toContainText("Ann's workspace");
  await expect(page.getByText('Example Travel')).toHaveCount(0);
  expect(state.calls.at(-1).accountId).toBe(ANN);
  await page.getByTestId('usage-period').selectOption('7');
  await expect(page.getByTestId('daily-cost-chart').getByRole('button')).toHaveCount(7);
  expect(state.calls.at(-1).accountId).toBe(ANN);
  await page.getByRole('button', { name: 'Show all accounts' }).click();
  await expect(page.getByText('Example Travel')).toBeVisible();
});

test('a failed load can be tried again', async ({ page }) => {
  const state = await open(page, { status: 500 });
  await expect(page.getByRole('alert')).toContainText('Unable to load usage');
  state.status = 200;
  await page.getByRole('button', { name: 'Retry' }).click();
  await expect(page.getByText('$19.63', { exact: true })).toBeVisible();
});

test('fits a phone without sideways page scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  await expect(page.getByText('$19.63', { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
});
