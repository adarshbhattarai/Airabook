import { test, expect } from '@playwright/test';
import { deleteDoc, writeDoc } from './helpers/emulator-admin.mjs';
import { mockPayment, plans, useBillingUser } from './helpers/billing-user.mjs';

// Plans, credit packs and the page after paying. Every payment call is mocked.
test.describe('Plans and payment', () => {
  test.skip(process.env.PLAYWRIGHT_USE_EMULATOR !== 'true', 'Needs the Firebase emulators.');
  const { uid, signIn } = useBillingUser('billing-demo-user');
  const main = (page) => page.getByRole('main').last();
  const open = async (page, path = '/billing') => {
    await page.goto(path, { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Plans & Credits' })).toBeVisible();
    return new URL(page.url()).origin;
  };

  test('a free account sees every plan, credit pack and credit cost', async ({ page }) => {
    await signIn(page, plans.free);
    await open(page);
    for (const text of [
      '$0', '$7/month', '$15/month', '$25/month',
      '3 books, up to 150 total pages', '50 MB storage cap', '150 starter credits with lightweight workspace limits',
      '2,500 monthly credits', '25 books, up to 5,000 total pages', '512 MB storage cap',
      '7,000 monthly credits', '100 books, up to 20,000 total pages', '2 GB storage cap', '1,750 credit rollover cap',
      '16,000 monthly credits', '500 books, up to 100,000 total pages', '8 GB storage cap', 'Priority queues and 4,000 credit rollover',
      '1,000 credits', '$5', '2,750 credits', '$12', '5,000 credits', '$20',
      'Generate one image', '24-30 credits', 'How credits work', 'Common credit costs', 'Usage status',
      'Creating blank books and pages uses workspace limits, not credits.',
      'We are still confirming your billing details.', '120 credits remaining', '150 included monthly credits',
      'Unlocked on Creator and above when credits are available.', 'Uses the same credit wallet as voice.',
    ]) await expect(main(page).getByText(text, { exact: true }).first(), text).toBeVisible();
    await expect(page.getByRole('button', { name: 'Manage', exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Manage subscription' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Start free' }).click();
    await expect(page).not.toHaveURL(/\/billing$/);
  });

  for (const [name, tier] of [['Creator', 'creator'], ['Pro', 'pro'], ['Premium', 'premium']]) {
    test(`Choose ${name} asks for that plan and opens its checkout`, async ({ page }) => {
      await signIn(page, plans.free);
      const origin = await open(page);
      const calls = await mockPayment(page, 'createSubscriptionCheckoutSession', { checkoutUrl: `${origin}/books?demo-checkout=${tier}` });
      await page.getByRole('button', { name: `Choose ${name}` }).click();
      await page.waitForURL(`**/books?demo-checkout=${tier}`);
      expect(calls).toEqual([{ tier, successUrl: `${origin}/billing/success`, cancelUrl: `${origin}/billing` }]);
    });
  }

  for (const [index, packId] of ['pack_1000', 'pack_2750', 'pack_5000'].entries()) {
    test(`buying ${packId} asks for that pack and opens its checkout`, async ({ page }) => {
      await signIn(page, plans.free);
      const origin = await open(page, '/donate');
      const calls = await mockPayment(page, 'createCreditPackCheckoutSession', { checkoutUrl: `${origin}/books?demo-checkout=${packId}` });
      await page.getByRole('button', { name: 'Buy pack' }).nth(index).click();
      await page.waitForURL(`**/books?demo-checkout=${packId}`);
      expect(calls).toEqual([{ packId, successUrl: `${origin}/billing/success`, cancelUrl: `${origin}/billing` }]);
    });
  }

  test('a checkout that fails says why, and other buttons wait while one is starting', async ({ page }) => {
    await signIn(page, plans.free);
    await open(page);
    let answer;
    await mockPayment(page, 'createSubscriptionCheckoutSession', () => new Promise((resolve) => { answer = resolve; }));
    await page.getByRole('button', { name: 'Choose Pro' }).click();
    await expect(page.getByRole('button', { name: 'Choose Creator' })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Buy pack' }).first()).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Refresh billing' })).toBeDisabled();
    await expect.poll(() => typeof answer).toBe('function');
    answer({ error: { status: 'INTERNAL', message: 'The demo checkout is closed.' } });
    await expect(page.getByText('Unable to start subscription checkout').first()).toBeVisible();
    await expect(page.getByText('The demo checkout is closed.').first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Choose Creator' })).toBeEnabled();

    await mockPayment(page, 'createCreditPackCheckoutSession', {});
    await page.getByRole('button', { name: 'Buy pack' }).first().click();
    await expect(page.getByText('Stripe credit pack checkout URL was not returned.').first()).toBeVisible();
    await expect(page).toHaveURL(/\/billing$/);
  });

  test('a paying account sees its renewal date and can open the billing portal', async ({ page }) => {
    await signIn(page, plans.pro);
    const origin = await open(page);
    await expect(main(page).getByText('Your plan renews on Jan 15, 2027.')).toBeVisible();
    await expect(main(page).getByText('6,400 credits remaining', { exact: true })).toBeVisible();
    await expect(main(page).getByText('Enabled on your account.')).toHaveCount(2);
    await expect(page.getByRole('button', { name: 'Refresh billing' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Manage', exact: true })).toHaveCount(3);
    const calls = await mockPayment(page, 'createBillingPortalSession', { url: `${origin}/books?demo-portal` });
    await page.getByRole('button', { name: 'Manage subscription' }).click();
    await page.waitForURL('**/books?demo-portal');
    expect(calls).toEqual([{ returnUrl: `${origin}/billing` }]);
  });

  test('cancelled, overdue and empty accounts are told so', async ({ page }) => {
    await signIn(page, { ...plans.pro, cancelAtPeriodEnd: true });
    await open(page);
    await expect(main(page).getByText('Your Pro access stays active until Jan 15, 2027.')).toBeVisible();
    await writeDoc(`users/${uid}`, { uid, displayName: 'Demo Writer', accessibleBookIds: [], billing: { ...plans.pastDue, creditBalance: 0 } });
    await expect(main(page).getByText('Your subscription needs attention before Pro features can continue.')).toBeVisible();
    await expect(main(page).getByText('Credits are exhausted. Buy a pack or wait for the next cycle.')).toBeVisible();
  });

  test('Refresh billing reports success and failure', async ({ page }) => {
    await signIn(page, plans.free);
    await open(page);
    const answers = [{}, { error: { status: 'INTERNAL', message: 'Refresh is resting.' } }];
    await mockPayment(page, 'refreshBillingState', () => answers.shift());
    await page.getByRole('button', { name: 'Refresh billing' }).click();
    await expect(page.getByText('Billing refreshed').first()).toBeVisible();
    await page.getByRole('button', { name: 'Refresh billing' }).click();
    await expect(page.getByText('Refresh is resting.').first()).toBeVisible();
  });

  test.describe('after paying', () => {
    const success = (page, query = '', path = '/billing/success') => page.goto(`${path}${query}`, { waitUntil: 'domcontentloaded' });

    test('an active subscription is confirmed', async ({ page }) => {
      await signIn(page, plans.pro);
      await success(page, '?flow=subscription&session_id=cs_demo_1');
      await expect(page.getByRole('heading', { name: 'Subscription is active' })).toBeVisible();
      for (const text of ['Billing update', 'Your Pro plan is active with 6,400 credits available.', 'Billing state: active', 'Credits available: 6,400', 'Stripe session: cs_demo_1']) await expect(page.getByText(text, { exact: true })).toBeVisible();
      await expect(page.getByText('Contact support@airabook.app', { exact: false })).toBeVisible();
      await page.getByRole('link', { name: 'Back to billing' }).click();
      await expect(page).toHaveURL(/\/billing$/);
    });

    test('a subscription still being confirmed refreshes by itself and on request', async ({ page }) => {
      const calls = await mockPayment(page, 'refreshBillingState', {});
      await signIn(page, plans.free);
      await success(page, '?flow=subscription');
      await expect(page.getByRole('heading', { name: 'Finishing your subscription' })).toBeVisible();
      await expect.poll(() => calls.length).toBeGreaterThan(0);
      const before = calls.length;
      await page.getByRole('button', { name: 'Refresh billing' }).click();
      await expect.poll(() => calls.length).toBeGreaterThan(before);
      await writeDoc(`users/${uid}`, { uid, displayName: 'Demo Writer', accessibleBookIds: [], billing: plans.pastDue });
      await expect(page.getByRole('heading', { name: 'Subscription needs attention' })).toBeVisible();
    });

    test('a credit pack shows the new balance', async ({ page }) => {
      await signIn(page, plans.pro);
      await success(page, '?flow=credit_pack&paymentId=none');
      await expect(page.getByRole('heading', { name: 'Credit pack successful' })).toBeVisible();
      await expect(page.getByText('Your credit pack checkout finished. Current balance: 6,400 credits.')).toBeVisible();
      await expect(page.getByText('Balance after your latest top-up.')).toBeVisible();
      await page.getByRole('link', { name: 'Go to dashboard' }).click();
      await expect(page).toHaveURL(/\/dashboard$/);
    });

    test('a support payment shows its amount once it is recorded', async ({ page }) => {
      const id = `demo-payment-${Date.now()}`;
      await writeDoc(`payments/${id}`, { userId: uid, amount: 1250, currency: 'usd', status: 'completed' });
      await signIn(page, plans.free);
      await success(page, `?paymentId=${id}`, '/donate/success');
      await expect(page.getByRole('heading', { name: 'Support payment successful' })).toBeVisible();
      for (const text of ['Your one-time support payment of $12.50 was successful.', '$12.50', 'Payment state: completed', `Payment ID: ${id}`]) await expect(page.getByText(text, { exact: true })).toBeVisible();
      await deleteDoc(`payments/${id}`);
    });

    test('opened without a payment, signed out, it is still waiting', async ({ page }) => {
      await success(page);
      await expect(page.getByRole('heading', { name: 'Thanks for supporting Airabook' })).toBeVisible();
      await expect(page.getByText('Payment state: waiting', { exact: true })).toBeVisible();
      await success(page, '?flow=subscription');
      await expect(page.getByText('Sign in again if needed so we can finish syncing your billing state.')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Sign in to refresh' })).toBeDisabled();
    });
  });
});
