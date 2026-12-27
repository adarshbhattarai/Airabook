import { test } from '@playwright/test';
import { createAuthUser, deleteAuthUser, deleteDoc, writeDoc } from './emulator-admin.mjs';
import { mockFirebaseCallable } from './mock-firebase-callable.mjs';
import { mockPersonalWorkspaceAccess } from './personal-workspace.mjs';

export const plans = {
  free: { planTier: 'free', planLabel: 'Free', planState: 'inactive', creditBalance: 120, includedCreditsMonthly: 150 },
  pro: { planTier: 'pro', planLabel: 'Pro', planState: 'active', creditBalance: 6400, includedCreditsMonthly: 7000, currentPeriodEnd: '2027-01-15T12:00:00Z' },
  pastDue: { planTier: 'creator', planLabel: 'Creator', planState: 'past_due', creditBalance: 40, includedCreditsMonthly: 2500 },
};

/** A demo account of its own on the Firebase emulators, for one spec file. */
export const useBillingUser = (uid) => {
  const account = { email: `${uid}@airabook.dev`, password: 'BillingDemo2026' };
  test.beforeAll(async () => {
    await deleteAuthUser(uid).catch(() => {});
    await createAuthUser({ uid, ...account });
  });
  test.afterAll(async () => {
    await deleteAuthUser(uid);
    await deleteDoc(`users/${uid}`);
  });
  return {
    uid,
    signIn: async (page, billing, extra = {}) => {
      await writeDoc(`users/${uid}`, {
        uid, email: account.email, displayName: 'Demo Writer', accessibleBookIds: [], accessibleAlbums: [], billing, ...extra,
      });
      await mockPersonalWorkspaceAccess(page);
      // The real functions would replace the name and credits seeded above.
      await mockFirebaseCallable(page, 'syncUserAuthFlags', () => ({ result: {} }));
      await mockFirebaseCallable(page, 'ensureCurrentUserCredits', () => ({ result: {} }));
      await page.goto('/login', { waitUntil: 'domcontentloaded' });
      await page.locator('input[type="email"]').fill(account.email);
      await page.locator('input[type="password"]').fill(account.password);
      await page.getByRole('button', { name: 'Sign in', exact: true }).click();
      await page.waitForURL('**/dashboard', { timeout: 15_000 });
    },
  };
};

/** Stands in for a payment function and records what it was asked for. Nothing reaches Stripe. */
export const mockPayment = async (page, name, answer) => {
  const calls = [];
  await mockFirebaseCallable(page, name, async (route) => {
    calls.push(route.request().postDataJSON().data);
    const body = typeof answer === 'function' ? await answer() : answer;
    return body.error ? body : { result: body };
  });
  return calls;
};
