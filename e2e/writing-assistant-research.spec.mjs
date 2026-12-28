import { test, expect } from '@playwright/test';
import { mockPersonalWorkspaceAccess } from './helpers/personal-workspace.mjs';

const query = 'What was NASA Artemis II designed to demonstrate?';
const claim = 'Artemis II was designed to test systems with a crew.';
const sourceUrl = 'https://example.org/research-fixture/source';
const suggestionUrl = 'https://www.google.com/search?q=NASA+Artemis+II';

test.beforeEach(() => {
  test.skip(process.env.PLAYWRIGHT_USE_EMULATOR !== 'true', 'Research browser tests use isolated emulator login.');
});

async function openWritingAssistant(page) {
  await page.setViewportSize({ width: 1520, height: 1000 });
  await mockPersonalWorkspaceAccess(page);
  await page.goto('/login');
  await page.locator('input[name="email"]').fill(process.env.PLAYWRIGHT_EMAIL);
  await page.locator('input[name="password"]').fill(process.env.PLAYWRIGHT_PASSWORD);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.waitForURL('**/dashboard');
  const book = process.env.PLAYWRIGHT_BOOK_ID || 'book-debug-001';
  const chapter = process.env.PLAYWRIGHT_CHAPTER_ID || 'chapter-001';
  await page.goto(`/book/${book}?chapter=${chapter}&page=page-001`);
  await expect(page.getByRole('complementary', { name: 'Writing assistant' })).toBeVisible();
  return page.getByRole('complementary', { name: 'Writing assistant' });
}

function sse(type, payload) {
  return `event: ${type}\ndata: ${JSON.stringify({ type, route: 'RESEARCH', conversationId: 'research-regression', ...payload })}\n\n`;
}

test('signs in, sends only the approved research query, and opens a cited source', async ({ page, context }) => {
  const requests = [];
  const answer = `## NASA mission\n\n${claim}\n\nVerify details in the mission overview.`;
  const retrievedAt = '2026-11-25T18:00:00Z';
  await context.route(sourceUrl, (route) => route.fulfill({ body: 'NASA mission source' }));
  await context.route(suggestionUrl, (route) => route.fulfill({ body: 'Google results for NASA Artemis II' }));
  await page.route('**/api/v1/chat/stream', async (route) => {
    const headers = {
      'Access-Control-Allow-Origin': route.request().headers().origin || '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'authorization, content-type',
    };
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    requests.push({
      body: route.request().postDataJSON(),
      authenticated: route.request().headers().authorization?.startsWith('Bearer '),
    });
    const research = {
      answer, retrievedAt,
      sources: [{ index: 2, title: 'NASA mission overview', url: sourceUrl }],
      citations: [{ start: answer.indexOf(claim), end: answer.indexOf(claim) + claim.length, sourceIndices: [2] }],
      searchQueries: ['NASA Artemis II'],
      searchSuggestionsHtml: `<style>.chip { padding: 4px; }</style><div onclick="document.body.dataset.executed = 'true'">
        <a class="chip" href="${suggestionUrl}">NASA Artemis II Google search</a>
        <a href="javascript:alert(1)">Unsafe suggestion</a><script>document.body.dataset.executed = 'true'</script></div>`,
    };
    const final = requests.length === 1
      ? sse('final', { research })
      : sse('final', { node: 'RESEARCH_NO_GROUNDING', content: 'No grounded results were found.' });
    return route.fulfill({
      status: 200,
      headers: { ...headers, 'Content-Type': 'text/event-stream; charset=utf-8' },
      body: sse('research_started', { content: 'Searching the web…' }) + final,
    });
  });

  const assistant = await openWritingAssistant(page);
  const editor = page.locator('[data-page-id="page-001"] [contenteditable="true"]').last();
  await editor.fill('Private unsaved manuscript for the research test.');
  const draft = assistant.getByRole('textbox', { name: 'Message writing assistant' });
  await draft.fill('Private message draft');
  const researchButton = assistant.getByRole('button', { name: 'Research online' });
  await researchButton.click();
  expect(requests).toHaveLength(0);
  const publicQuery = assistant.getByRole('textbox', { name: 'Public search query' });
  await expect(publicQuery).toHaveValue('');
  await publicQuery.fill(query);
  await assistant.getByRole('button', { name: 'Search web' }).click();

  const result = assistant.getByRole('region', { name: 'Web research result' });
  await expect(result.getByRole('heading', { name: 'NASA mission' })).toBeVisible();
  await expect(result.locator('time')).toHaveAttribute('datetime', retrievedAt);
  expect(requests).toEqual([{
    authenticated: true,
    body: { contextType: 'ASSISTANT', inputMode: 'TEXT', message: query, research: { query } },
  }]);
  await expect(draft).toHaveValue('Private message draft');

  await result.getByText('Sources (1)', { exact: true }).click();
  const source = result.getByRole('link', { name: 'NASA mission overview' });
  await expect(source).toHaveAttribute('href', sourceUrl);
  await expect(result.locator('details li').getByText(claim, { exact: true })).toBeVisible();
  const [sourceTab] = await Promise.all([page.waitForEvent('popup'), source.click()]);
  await expect(sourceTab.locator('body')).toHaveText('NASA mission source');
  await sourceTab.close();

  const suggestions = result.getByRole('group', { name: 'Google Search Suggestions' });
  const suggestion = suggestions.getByRole('link', { name: 'NASA Artemis II Google search' });
  await expect(suggestion).toHaveAttribute('href', suggestionUrl);
  await expect(suggestions.getByText('Unsafe suggestion')).toHaveCount(0);
  const [searchTab] = await Promise.all([page.waitForEvent('popup'), suggestion.click()]);
  await expect(searchTab.locator('body')).toHaveText('Google results for NASA Artemis II');
  await searchTab.close();

  await researchButton.click();
  await publicQuery.fill('A query with no matching source');
  await publicQuery.press('Enter');
  await expect(assistant.getByRole('status').filter({ hasText: 'No grounded results were found.' })).toBeVisible();
  expect(requests[1].body.conversationId).toBe('research-regression');
  expect(requests).toHaveLength(2);
});

test('receives a live grounded answer through Spring after emulator login', async ({ page }) => {
  test.skip(process.env.PLAYWRIGHT_RESEARCH_LIVE !== 'true', 'Opt in to a live Vertex AI call through local Spring.');
  test.setTimeout(60_000);
  const assistant = await openWritingAssistant(page);
  await assistant.getByRole('button', { name: 'Research online' }).click();
  await assistant.getByRole('textbox', { name: 'Public search query' }).fill(query);
  const responsePromise = page.waitForResponse((response) =>
    response.url().endsWith('/api/v1/chat/stream') && response.request().method() === 'POST');
  await assistant.getByRole('button', { name: 'Search web' }).click();
  const response = await responsePromise;
  expect(response.ok()).toBe(true);
  expect(response.request().postDataJSON().research).toEqual({ query });
  const result = assistant.getByRole('region', { name: 'Web research result' });
  await expect(result).toBeVisible({ timeout: 25_000 });
  await expect(result.locator('time')).toHaveAttribute('datetime', /^\d{4}-\d{2}-\d{2}T/);
  const suggestions = result.getByRole('group', { name: 'Google Search Suggestions' });
  if (await suggestions.count()) {
    await expect(suggestions.getByRole('link').first()).toBeVisible();
  }
  await result.locator('summary').click();
  const source = result.locator('details').getByRole('link').first();
  await expect(source).toHaveAttribute('href', /^https?:\/\//);
});
