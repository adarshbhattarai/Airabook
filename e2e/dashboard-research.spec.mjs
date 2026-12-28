import { test, expect } from '@playwright/test';
import { mockPersonalWorkspaceAccess } from './helpers/personal-workspace.mjs';

const conversationId = 'dashboard-research-regression';
const query = 'How did bookshops operate in 1920s Paris?';
const claim = 'Some Paris bookshops also served as lending libraries.';
const sourceUrl = 'https://example.org/dashboard-research/bookshops';
const suggestionUrl = 'https://www.google.com/search?q=1920s+Paris+bookshops';

function sse(type, payload) {
  return `event: ${type}\ndata: ${JSON.stringify({ type, conversationId, ...payload })}\n\n`;
}

test('researches from the dashboard composer and continues the conversation', async ({ page, context }) => {
  test.skip(process.env.PLAYWRIGHT_USE_EMULATOR !== 'true', 'Dashboard research uses isolated emulator login.');
  await mockPersonalWorkspaceAccess(page);
  await context.route(sourceUrl, (route) => route.fulfill({ body: 'Paris bookshop source' }));

  const requests = [];
  const answer = `## Paris bookshops\n\n${claim}`;
  const claimStart = answer.indexOf(claim);
  const groundedResult = {
    answer,
    retrievedAt: '2026-11-25T18:00:00Z',
    sources: [{ index: 2, title: 'Paris bookshop archive', url: sourceUrl }],
    citations: [{ start: claimStart, end: claimStart + claim.length, sourceIndices: [2] }],
    searchSuggestionsHtml: `<a href="${suggestionUrl}">Paris bookshops on Google</a>`,
  };
  let finishFirstSearch;
  const firstSearch = new Promise((resolve) => { finishFirstSearch = resolve; });

  await page.route('**/api/v1/chat/stream', async (route) => {
    const request = route.request();
    const headers = {
      'Access-Control-Allow-Origin': request.headers().origin || '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'authorization, content-type',
    };
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });

    const body = request.postDataJSON();
    requests.push({ body, authenticated: request.headers().authorization?.startsWith('Bearer ') });
    if (requests.length === 1) await firstSearch;
    let response;
    if (body.metadata?.isSurprise) {
      response = sse('final', { content: 'Try a book about a traveling library.' });
    } else if (!body.research) {
      response = sse('final', { content: 'Let’s outline your mystery.' });
    } else if (requests.length === 3) {
      response = sse('error', { route: 'RESEARCH', content: 'Online research took too long. Try again.' });
    } else {
      response = sse('research_started', { route: 'RESEARCH' })
        + sse('final', { route: 'RESEARCH', research: groundedResult });
    }
    return route.fulfill({
      status: 200,
      headers: { ...headers, 'Content-Type': 'text/event-stream; charset=utf-8' },
      body: response,
    });
  });

  await page.goto('/login');
  await page.locator('input[name="email"]').fill(process.env.PLAYWRIGHT_EMAIL);
  await page.locator('input[name="password"]').fill(process.env.PLAYWRIGHT_PASSWORD);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.waitForURL('**/dashboard');
  await page.getByRole('button', { name: 'Add to message' }).click();
  await page.getByRole('menuitem', { name: 'Add context' }).click();
  await page.getByRole('menuitem', { name: 'Debug Test Book' }).click();

  const message = page.getByRole('textbox', { name: 'Message Aira' });
  const placeholder = await message.getAttribute('placeholder');
  const send = page.getByRole('button', { name: 'Send', exact: true });
  const researchButton = page.getByRole('button', { name: 'Research online' });
  await researchButton.click();
  await expect(researchButton).toHaveAttribute('aria-pressed', 'true');
  const selectedFill = await page.evaluate(() => {
    const probe = document.body.appendChild(document.createElement('i'));
    probe.style.backgroundColor = 'hsl(var(--selected))';
    const color = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return color;
  });
  await expect(researchButton).toHaveCSS('background-color', selectedFill);
  await expect(message).toHaveAttribute('placeholder', placeholder);
  await expect(message).toHaveValue('');
  await expect(send).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Add to message' })).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Surprise me' })).toBeEnabled();
  await page.getByRole('button', { name: 'Add to message' }).click();
  await expect(page.getByRole('menuitem', { name: 'Upload files' })).toBeEnabled();
  await expect(page.getByRole('menuitem', { name: 'Add context' })).toBeEnabled();
  await page.keyboard.press('Escape');
  await expect(page.locator('form').getByText('Debug Test Book', { exact: true })).toBeVisible();

  const suggestion = page.getByRole('button', { name: 'A mystery novel set in 1920s Paris' });
  await suggestion.click();
  await expect(message).toHaveValue('A mystery novel set in 1920s Paris');
  await message.fill(query);
  await researchButton.click();
  await expect(researchButton).toHaveAttribute('aria-pressed', 'false');
  await expect(message).toHaveValue(query);
  await researchButton.click();
  await expect(message).toHaveValue(query);
  expect(requests).toHaveLength(0);
  await send.click();
  try {
    await expect(page.getByRole('status').filter({ hasText: 'Searching the web…' })).toBeVisible();
    await expect(message).toBeDisabled();
  } finally {
    finishFirstSearch();
  }

  const result = page.getByRole('region', { name: 'Web research result' });
  await expect(result.getByRole('heading', { name: 'Paris bookshops' })).toBeVisible();
  await expect(result.locator('time')).toHaveAttribute('datetime', groundedResult.retrievedAt);
  expect(requests).toEqual([{
    authenticated: true,
    body: { contextType: 'ASSISTANT', inputMode: 'TEXT', message: query, research: { query } },
  }]);
  await expect(researchButton).toHaveAttribute('aria-pressed', 'false');
  await expect(message).toHaveValue('');
  await expect(page.locator('form').getByText('Debug Test Book', { exact: true })).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  // Firebase adds a fixed status banner that can cover the bottom composer in this viewport.
  await page.addStyleTag({ content: '.firebase-emulator-warning { pointer-events: none; }' });
  await result.getByText('Sources (1)', { exact: true }).click();
  await expect(result.locator('details').getByText(claim, { exact: true })).toBeVisible();
  await expect(result.getByRole('link', { name: 'Paris bookshops on Google' })).toHaveAttribute('href', suggestionUrl);
  const source = result.getByRole('link', { name: 'Paris bookshop archive' });
  await expect(source).toHaveAttribute('href', sourceUrl);
  const [sourceTab] = await Promise.all([page.waitForEvent('popup'), source.click()]);
  await expect(sourceTab.locator('body')).toHaveText('Paris bookshop source');
  await sourceTab.close();

  const draft = 'Outline a mystery using my notes.';
  await message.fill(draft);
  await send.click();
  await expect(page.getByText('Let’s outline your mystery.', { exact: true })).toBeVisible();
  expect(requests[1]).toEqual({
    authenticated: true,
    body: {
      contextType: 'DASHBOARD', inputMode: 'TEXT', message: draft, scopeId: 'dashboard', conversationId,
      metadata: { source: 'dashboard', bookId: 'book-debug-001' },
    },
  });

  await researchButton.click();
  const followUp = 'Where can I find historical photographs of Paris bookshops?';
  await message.fill(followUp);
  await message.press('Enter');
  await expect(page.getByRole('status').filter({ hasText: 'Online research took too long.' })).toBeVisible();
  await expect(message).toHaveValue(followUp);
  await expect(researchButton).toHaveAttribute('aria-pressed', 'true');
  await send.click();
  await expect(result).toHaveCount(2);
  const followUpRequest = {
    authenticated: true,
    body: { contextType: 'ASSISTANT', inputMode: 'TEXT', message: followUp, research: { query: followUp }, conversationId },
  };
  expect(requests.slice(2)).toEqual([followUpRequest, followUpRequest]);

  await researchButton.click();
  await page.getByRole('button', { name: 'Add to message' }).click();
  await page.getByRole('menuitem', { name: 'Surprise me' }).click();
  await expect(page.getByText('Try a book about a traveling library.', { exact: true })).toBeVisible();
  await expect(researchButton).toHaveAttribute('aria-pressed', 'false');
  expect(requests[4].body).toMatchObject({
    contextType: 'DASHBOARD',
    message: 'Surprise me with a creative book idea!',
    metadata: { isSurprise: true },
  });
});
