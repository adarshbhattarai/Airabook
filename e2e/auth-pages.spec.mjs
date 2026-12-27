/**
 * What the sign-in, sign-up and reset pages do besides the happy path: errors, waiting states, links that keep the
 * page someone came from, and the public header. Runs only against the emulators.
 */
import { test, expect } from '@playwright/test';
import { mockPersonalWorkspaceAccess } from './helpers/personal-workspace.mjs';

const email = process.env.PLAYWRIGHT_EMAIL || '';
const password = process.env.PLAYWRIGHT_PASSWORD || '';
const authEmulator = `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST || '127.0.0.1:9099'}`;

const submit = (page) => page.locator('form button[type="submit"]');
const header = (page) => page.getByRole('navigation');
const message = (page, text) => page.getByRole('status').or(page.locator('li')).filter({ hasText: text }).first();
const signIn = async (page, secret = password) => {
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(secret);
  await submit(page).click();
};

test.describe('Sign-in pages', () => {
  test.skip(process.env.PLAYWRIGHT_USE_EMULATOR !== 'true' || !email || !password, 'Runs only against the emulators.');
  test.beforeEach(async ({ page }) => { await mockPersonalWorkspaceAccess(page); });

  test('a wrong password says so, keeps what was typed and can be tried again', async ({ page }) => {
    await page.goto('/login');
    await expect(page).toHaveTitle('Login - Airabook');
    let release;
    const held = new Promise((resolve) => { release = resolve; });
    await page.route('**/accounts:signInWithPassword**', async (route) => { await held; await route.continue(); });
    await signIn(page, 'not-the-password');
    await expect(submit(page)).toBeDisabled();
    await expect(submit(page)).toHaveText('Signing in...');
    release();
    await expect(message(page, 'Unable to sign in')).toContainText('Please check your email and password and try again.');
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByLabel('Email address')).toHaveValue(email);
    await expect(submit(page)).toHaveText('Sign in');
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByLabel('Password', { exact: true }).press('Enter');
    await page.waitForURL('**/dashboard');
  });

  test('the fields work with password managers and are required', async ({ page }) => {
    const field = async (label) => page.getByLabel(label, { exact: true }).evaluate((input) => [input.type, input.name, input.autocomplete, input.required]);
    await page.goto('/login');
    expect(await field('Email address')).toEqual(['email', 'email', 'email', true]);
    expect(await field('Password')).toEqual(['password', 'password', 'current-password', true]);
    await submit(page).click();
    await expect(page.getByLabel('Email address')).toBeFocused();
    await page.goto('/signup');
    expect(await field('Your name')).toEqual(['text', 'name', 'name', true]);
    expect(await field('Email address')).toEqual(['email', 'email', 'email', true]);
    expect(await field('Password')).toEqual(['password', 'password', 'new-password', true]);
    await page.goto('/forgot-password');
    expect(await page.locator('#email-address').evaluate((input) => [input.type, input.name, input.autocomplete, input.required])).toEqual(['email', 'email', 'email', true]);
  });

  test('after signing in, the page someone asked for opens', async ({ page }) => {
    await page.goto('/books?sort=recent#saved');
    await expect(page).toHaveURL(/\/v2\/login$/);
    await signIn(page);
    await expect(page).toHaveURL(/\/books\?sort=recent#saved$/);
  });

  test('an invitations link asks for sign-in, also by way of sign-up, before it shows anything', async ({ page }) => {
    await page.goto('/v2/workspaces');
    await expect(page).toHaveURL(/\/v2\/personal-login$/);
    await page.getByRole('link', { name: 'Sign up', exact: true }).click();
    await expect(page).toHaveURL(/\/v2\/personal-signup$/);
    await page.getByRole('link', { name: 'Sign in', exact: true }).click();
    await signIn(page);
    await page.waitForURL('**/dashboard');
    await page.goto('/v2/workspaces');
    await expect(page.getByRole('heading', { name: 'Your Airabook workspaces' })).toBeVisible();
  });

  test('an email that already has an account cannot sign up again', async ({ page }) => {
    await page.goto('/signup');
    await expect(page).toHaveTitle('Signup - Airabook');
    await page.getByLabel('Your name').fill('Someone Else');
    await signIn(page, 'Another-Pass-1');
    await expect(message(page, 'Unable to create your account')).toContainText('Please check your details and try again.');
    await expect(page).toHaveURL(/\/signup$/);
    await expect(page.getByLabel('Your name')).toHaveValue('Someone Else');
    await expect(submit(page)).toHaveText('Create Account');
    await expect(submit(page)).toBeEnabled();
  });

  test('a reset link is sent, and a failure says so', async ({ page, request }) => {
    await page.goto('/login');
    await page.getByRole('link', { name: 'Forgot your password?' }).click();
    await expect(page).toHaveURL(/\/forgot-password$/);
    await expect(page.getByRole('heading', { name: 'Forgot Password?' })).toBeVisible();
    const field = page.locator('#email-address');
    const resets = async () => (await (await request.get(`${authEmulator}/emulator/v1/projects/demo-project/oobCodes`)).json())
      .oobCodes.filter((code) => code.requestType === 'PASSWORD_RESET' && code.email === email).length;
    const before = await resets();
    let release;
    const held = new Promise((resolve) => { release = resolve; });
    await page.route('**/accounts:sendOobCode**', async (route) => { await held; await route.continue(); }, { times: 1 });
    await field.fill(email);
    await submit(page).click();
    await expect(submit(page)).toBeDisabled();
    await expect(submit(page)).toHaveText('Sending...');
    release();
    await expect(message(page, 'Reset link sent!')).toContainText('Please check your email for a link to reset your password.');
    expect(await resets()).toBe(before + 1);
    await expect(submit(page)).toHaveText('Send Reset Link');

    await page.route('**/accounts:sendOobCode**', (route) => route.abort());
    await submit(page).click();
    await expect(message(page, 'Uh oh! Something went wrong.')).toContainText('There was a problem with your request.');
    await expect(field).toHaveValue(email);
    await page.getByRole('link', { name: 'Back to Login' }).click();
    await expect(page).toHaveURL(/\/login$/);
  });

  test('the public header links to sign-in, sign-up, home and plans', async ({ page }) => {
    await page.goto('/login');
    await expect(header(page).getByRole('link')).toHaveText(['Login', 'Signup']);
    await header(page).getByRole('link', { name: 'Signup' }).click();
    await expect(page).toHaveURL(/\/v2\/personal-signup$/);
    await page.goto('/forgot-password');
    await expect(header(page).getByRole('link')).toHaveText(['Home', 'Login', 'Signup']);
    await header(page).getByRole('button', { name: 'Plans & Credits' }).click();
    await expect(page).toHaveURL(/\/v2\/login$/);
    await header(page).getByText('Airäbook').click();
    await expect(page).toHaveURL(/127\.0\.0\.1:\d+\/$|localhost:\d+\/$/);
  });

  test('someone who is signed in sees their name and can log out from the header', async ({ page }) => {
    await page.goto('/login');
    await signIn(page);
    await page.waitForURL('**/dashboard');
    await page.goto('/forgot-password');
    await expect(header(page).getByRole('link', { name: 'Dashboard' })).toBeVisible();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('button', { name: 'Open navigation menu' }).click();
    await expect(header(page).getByRole('link')).toHaveText(['Home', 'Dashboard']);
    await header(page).getByRole('button', { name: 'Logout' }).click();
    await expect(message(page, "You've been logged out.")).toBeVisible();
    await expect(page).toHaveURL(/:\d+\/$/);
  });
});
