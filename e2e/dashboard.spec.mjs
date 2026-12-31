// The dashboard chat on the auth and Firestore emulators, with every Spring call mocked: live replies, failures,
// conversation history, action cards, attachments, knowledge collections and the Chat/Talk switch.
// A small stand-in for the chat stream lets a test decide when each part of a reply arrives.
import { test, expect } from '@playwright/test';
import { createAuthUser, deleteAuthUser, deleteDoc, writeDoc } from './helpers/emulator-admin.mjs';
import { mockPersonalWorkspaceAccess } from './helpers/personal-workspace.mjs';

const run = Date.now().toString(36);
const uid = `dashboard-e2e-${run}`;
const login = { email: `${uid}@airabook.dev`, password: 'DashboardDemo2026' };
const TEAM = 'team-e2e';
const json = (body, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) });
const conversations = Array.from({ length: 12 }, (_, index) => ({
  conversationId: `talk-${index + 1}`, title: `Talk ${index + 1}`, preview: `About ${index + 1}`,
  updatedAt: new Date(Date.UTC(2026, 10, 30 - index)).toISOString(),
}));

const profile = (planTier = 'creator') => ({
  uid, email: login.email, displayName: 'Dashboard Tester',
  accessibleBookIds: [{ bookId: 'book-e2e', title: 'Tide book', isOwner: true, ownerId: uid }], accessibleAlbums: [],
  billing: { planTier, planLabel: planTier === 'free' ? 'Free' : 'Creator', planState: 'active', creditBalance: 100 },
  quotaCounters: { storageBytesUsed: 0 },
});

/** Replaces the chat stream: `chat.requests` lists the calls, `chat.send/end/fail` drive reply number `index`. */
const controlChat = async (page) => {
  await page.addInitScript(() => {
    const realFetch = window.fetch.bind(window);
    const replies = [];
    window.chat = {
      requests: [],
      status: 200,
      send: (index, event, data) => replies[index].enqueue(new TextEncoder().encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)),
      end: (index) => replies[index].close(),
      fail: (index) => replies[index].error(new TypeError('network error')),
    };
    window.fetch = (input, init) => {
      if (!String(input?.url || input).includes('/chat/stream')) return realFetch(input, init);
      window.chat.requests.push(JSON.parse(init.body));
      if (window.chat.status !== 200) return Promise.resolve(new Response('{"message":"Down"}', { status: window.chat.status, headers: { 'Content-Type': 'application/json' } }));
      const body = new ReadableStream({ start: (controller) => { replies.push(controller); } });
      return Promise.resolve(new Response(body, { status: 200, headers: { 'Content-Type': 'text/event-stream' } }));
    };
  });
  const call = (name, ...args) => page.evaluate(([method, values]) => window.chat[method](...values), [name, args]);
  return {
    requests: () => page.evaluate(() => window.chat.requests),
    waitFor: (count) => expect.poll(() => page.evaluate(() => window.chat.requests.length)).toBe(count),
    status: (status) => page.evaluate((value) => { window.chat.status = value; }, status),
    send: (index, event, data) => call('send', index, event, data),
    end: (index) => call('end', index),
    fail: (index) => call('fail', index),
    reply: async (index, data) => { await call('send', index, 'final', data); await call('end', index); },
  };
};

const open = async (page, { path = '/dashboard', history = () => json({ items: [] }), enterprise = false } = {}) => {
  const calls = { history: [], opened: [] };
  await page.route('**/api/v1/**', (route) => route.fulfill(json({ items: [], data: [], content: [] })));
  await mockPersonalWorkspaceAccess(page);
  if (enterprise) {
    await page.route(/\/api\/v1\/me(?:\?.*)?$/, (route) => route.fulfill(json({
      user: { id: uid, status: 'ACTIVE', systemRole: 'USER' },
      accounts: [['smoke-personal', 'PERSONAL', 'PERSONAL_OWNER'], [TEAM, 'ENTERPRISE', 'OWNER']].map(([id, type, role]) => ({
        id, type, role, name: id, slug: id, accountStatus: 'ACTIVE', membershipStatus: 'ACTIVE',
      })),
    })));
  }
  await page.route('**/api/v1/conversation-history?**', (route) => {
    const page = Number(new URL(route.request().url()).searchParams.get('page'));
    calls.history.push(page);
    return route.fulfill(history(page, calls.history.length));
  });
  const chat = await controlChat(page);
  await page.goto('/login', { waitUntil: 'domcontentloaded' });
  await page.locator('input[name="email"]').fill(login.email);
  await page.locator('input[name="password"]').fill(login.password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.waitForURL(/\/(dashboard|v2\/)/);
  if (path !== '/dashboard' || !page.url().includes('/dashboard')) await page.goto(path);
  await expect(message(page)).toBeVisible();
  return { chat, calls };
};
const pagedHistory = (page) => json({ items: conversations.slice((page - 1) * 5, page * 5), page, size: 5, totalPages: 3 });

const message = (page) => page.getByRole('textbox', { name: 'Message Aira' });
const sendButton = (page) => page.getByRole('button', { name: 'Send', exact: true });
const historyButton = (page) => page.getByRole('button', { name: 'Conversation history' });
const historyPanel = (page) => page.getByRole('dialog', { name: 'Conversation history' });
const ask = async (page, chat, text, index) => {
  await message(page).fill(text);
  await message(page).press('Enter');
  await chat.waitFor(index + 1);
};

test.describe('Dashboard chat', () => {
  test.skip(process.env.PLAYWRIGHT_USE_EMULATOR !== 'true', 'Needs the auth and Firestore emulators.');
  test.setTimeout(60_000);

  test.beforeAll(async () => { await createAuthUser({ uid, ...login }); });
  test.beforeEach(async () => { await writeDoc(`users/${uid}`, profile()); });
  test.afterAll(async () => { await deleteAuthUser(uid); await deleteDoc(`users/${uid}`); });

  test('a reply arrives live, is sent once, and the next message continues the conversation', async ({ page }) => {
    const { chat } = await open(page);
    await message(page).fill('Line one');
    await message(page).press('Shift+Enter');
    await expect(message(page)).toHaveValue('Line one\n');
    await message(page).fill('Tell me about tides');
    await message(page).evaluate((element) => {
      for (let i = 0; i < 3; i += 1) element.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    });
    await chat.waitFor(1);
    await expect(page.getByTestId('chat-working').getByText('Thinking…', { exact: true })).toBeVisible();
    await expect(message(page)).toBeDisabled();
    await expect(message(page)).toHaveValue('');
    await expect(page.getByRole('button', { name: /Thinking/ }).last()).toBeDisabled();

    await chat.send(0, 'token', { text: 'The Moon ' });
    await chat.send(0, 'token', { text: 'pulls.' });
    await expect(page.getByText('The Moon pulls.', { exact: true })).toBeVisible();
    await chat.reply(0, { text: 'Tides follow the Moon.', conversationId: 'tides-1' });
    await expect(page.getByText('Tides follow the Moon.', { exact: true })).toBeVisible();
    await expect(page.getByText('The Moon pulls.', { exact: true })).toBeHidden();
    await page.getByRole('button', { name: 'Thinking' }).click();
    await expect(page.getByText('The Moon pulls.', { exact: true })).toBeVisible();

    await ask(page, chat, 'And the Sun?', 1);
    const requests = await chat.requests();
    expect(requests).toHaveLength(2);
    expect(requests[0]).toEqual({ contextType: 'DASHBOARD', inputMode: 'TEXT', message: 'Tell me about tides', scopeId: 'dashboard', metadata: { source: 'dashboard' } });
    expect(requests[1].conversationId).toBe('tides-1');
    await chat.reply(1, { text: 'It helps.' });
    await expect(page.getByText('It helps.', { exact: true })).toBeVisible();
  });

  test('the plus menu holds files, books and ideas, and every control sits on one row', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const { chat } = await open(page);
    const add = page.getByRole('button', { name: 'Add to message' });
    const rowOf = async () => Promise.all([add, page.getByRole('button', { name: 'Research online' }), sendButton(page)]
      .map(async (control) => { const box = await control.boundingBox(); return Math.round(box.y + box.height / 2); }));
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 844 });
      const centres = await rowOf();
      expect(Math.max(...centres) - Math.min(...centres), String(width)).toBeLessThanOrEqual(1);
    }
    await add.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('menuitem', { name: 'Upload files' })).toBeVisible();
    await page.getByRole('menuitem', { name: 'Add context' }).click();
    await page.getByTestId('composer-context-back').click();
    await page.getByRole('menuitem', { name: 'Add context' }).click();
    await page.getByRole('menuitem', { name: 'Tide book' }).click();
    await expect(page.getByRole('button', { name: 'Remove context' })).toBeVisible();
    await ask(page, chat, 'Hello', 0);
    expect((await chat.requests())[0].metadata.bookId).toBe('book-e2e');
  });

  test('the empty dashboard is centered with a glow, and the view switch is two round labelled buttons', async ({ page }) => {
    const { chat } = await open(page);
    const heading = page.getByRole('heading', { name: 'What do you want to create?' });
    await expect(heading).toHaveCSS('text-align', 'center');
    const glow = page.locator('form.composer-glow');
    await expect(glow).toHaveCount(1);
    expect(await glow.evaluate((form) => Number(getComputedStyle(form, '::before').opacity))).toBeGreaterThan(0);

    const chatView = page.getByRole('tab', { name: 'Chat view' });
    await expect(chatView).toHaveAttribute('aria-selected', 'true');
    await expect(chatView).toHaveText('');
    const box = await chatView.boundingBox();
    expect(box.width).toBe(box.height);
    // A finger needs a bigger one, and the row still fits.
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(chatView).toHaveCSS('width', '40px');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

    // The glow leaves once there is a conversation to read.
    await ask(page, chat, 'Hello', 0);
    await expect(glow).toHaveCount(0);
  });

  test('a wide table in a reply scrolls inside its own box', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const { chat } = await open(page);
    await ask(page, chat, 'Compare the tides', 0);
    const cells = ['Spring tide', 'Neap tide', 'Highest water', 'Lowest water', 'Moon position'];
    const row = (items) => `| ${items.join(' | ')} |`;
    await chat.reply(0, { text: [row(cells), row(cells.map(() => '---')), row(cells)].join('\n'), conversationId: 'table-1' });
    const table = page.getByRole('region', { name: 'Table' });
    await expect(table.getByRole('columnheader')).toHaveCount(5);
    expect(await table.evaluate((element) => element.scrollWidth > element.clientWidth)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  });

  test('a reply that is still arriving blocks a new or another conversation, and survives the Talk view', async ({ page }) => {
    const { chat } = await open(page, { history: pagedHistory });
    await ask(page, chat, 'Tell me about tides', 0);
    await chat.send(0, 'token', { text: 'First part.' });
    await historyButton(page).click();
    await expect(historyPanel(page).getByRole('button', { name: /^Talk 1\b/ })).toBeDisabled();
    await expect(historyPanel(page).getByRole('button', { name: 'New', exact: true })).toBeDisabled();
    await page.keyboard.press('Escape');
    await expect(historyPanel(page)).toHaveCount(0);

    await page.getByRole('tab', { name: 'Talk view' }).click();
    await expect(page.getByRole('button', { name: 'Start talk mode' }).first()).toBeVisible();
    await chat.reply(0, { text: 'The whole answer.', conversationId: 'tides-2' });
    await page.getByRole('tab', { name: 'Chat view' }).click();
    await expect(page.getByText('The whole answer.', { exact: true })).toBeVisible();
    await expect(message(page)).toBeEnabled();

    await historyButton(page).click();
    await historyPanel(page).getByRole('button', { name: 'New', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'What do you want to create?' })).toBeVisible();
    await expect(page.getByText('The whole answer.', { exact: true })).toHaveCount(0);
    await ask(page, chat, 'Something new', 1);
    expect((await chat.requests())[1].conversationId).toBeUndefined();
  });

  test('a reply that finishes after leaving the page is in the history on return', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const { chat } = await open(page);
    await ask(page, chat, 'Tell me about tides', 0);
    await chat.send(0, 'token', { text: 'First part.' });
    await page.getByRole('link', { name: /^(My )?Books$/i }).or(page.getByRole('button', { name: /^(My )?Books$/i })).first().click();
    await page.waitForURL('**/books');
    await chat.reply(0, { text: 'Finished later.', conversationId: 'left-1' });
    await page.goBack();
    await expect(page.getByRole('heading', { name: 'What do you want to create?' })).toBeVisible();
    await expect(message(page)).toBeEnabled();
    await historyButton(page).click();
    await expect(historyPanel(page).getByRole('button', { name: /Tell me about tides.*Finished later\./s })).toBeEnabled();
    expect(errors).toEqual([]);
  });

  test('a failed or interrupted reply says so, and the next message works', async ({ page }) => {
    const { chat } = await open(page);
    const failure = page.getByText("I'm sorry, I encountered an error. Please try again.", { exact: true });
    await chat.status(500);
    await ask(page, chat, 'One', 0);
    await expect(failure).toHaveCount(1);
    await chat.status(200);
    await ask(page, chat, 'Two', 1);
    await chat.send(0, 'error', { message: 'Out of credits' });
    await chat.end(0);
    await expect(failure).toHaveCount(2);
    await ask(page, chat, 'Three', 2);
    await chat.send(1, 'token', { text: 'Half an ' });
    await chat.fail(1);
    await expect(failure).toHaveCount(3);
    // A stream that ends without its last event keeps the text that arrived.
    await ask(page, chat, 'Four', 3);
    await chat.send(2, 'token', { text: 'Short answer.' });
    await chat.end(2);
    await expect(page.getByText('Short answer.', { exact: true }).last()).toBeVisible();
    await expect(message(page)).toBeEnabled();
    await expect(failure).toHaveCount(3);
  });

  test('history loads page by page, opens a conversation and continues it', async ({ page }) => {
    const { chat, calls } = await open(page, {
      history: (number, count) => (count === 1 ? json({ message: 'History is down' }, 500) : pagedHistory(number)),
    });
    await page.route('**/api/v1/conversations/*', (route) => {
      const id = route.request().url().split('/').pop();
      return route.fulfill(json({ conversationId: id, title: 'Talk 7', messages: [{ role: 'user', content: 'Old question' }, { role: 'assistant', content: 'Old answer' }] }));
    });
    await historyButton(page).click();
    await expect(historyPanel(page)).toContainText('History is down');
    await historyPanel(page).getByRole('button', { name: 'Retry' }).click();
    const items = historyPanel(page).getByRole('button', { name: /^Talk \d/ });
    await expect(items).toHaveCount(5);
    for (const count of [10, 12]) {
      await items.last().scrollIntoViewIfNeeded();
      await items.last().evaluate((element) => { const list = element.parentElement.closest('[class*=overflow-y], .dashboard-history-list') || element.parentElement; list.scrollTop = list.scrollHeight; });
      await expect(items).toHaveCount(count);
    }
    expect(calls.history).toEqual([1, 1, 2, 3]);

    await items.filter({ hasText: 'Talk 7' }).click();
    await expect(historyPanel(page)).toHaveCount(0);
    await expect(page.getByText('Old answer', { exact: true })).toBeVisible();
    await ask(page, chat, 'Go on', 0);
    expect((await chat.requests())[0].conversationId).toBe('talk-7');
    await chat.reply(0, { text: 'Going on.', conversationId: 'talk-7' });
    await expect(page.getByText('Going on.', { exact: true })).toBeVisible();
    // The message box says nothing about the chat it continues.
    await expect(page.locator('form').filter({ has: message(page) })).not.toContainText('Talk 7');

    // Leaving the chat: the next message starts a new one.
    const newConversation = page.getByRole('button', { name: 'New conversation', exact: true });
    await newConversation.click();
    await expect(newConversation).toBeDisabled();
    await ask(page, chat, 'Start over', 1);
    expect((await chat.requests())[1].conversationId || '').toBe('');
  });

  test('a conversation that cannot be opened says so, and the next message does not go into it', async ({ page }) => {
    const { chat } = await open(page, { history: (number) => pagedHistory(number) });
    let down = true;
    await page.route('**/api/v1/conversations/*', (route) => {
      const id = route.request().url().split('/').pop();
      if (down && id === 'talk-2') return route.fulfill(json({ message: 'Down' }, 500));
      return route.fulfill(json({ conversationId: id, title: id, messages: [{ role: 'user', content: 'Old question' }, { role: 'assistant', content: `Answer of ${id}` }] }));
    });
    const failure = page.getByRole('alert').filter({ hasText: 'Couldn’t open “Talk 2”' });
    const pick = async (title) => {
      await historyButton(page).click();
      await historyPanel(page).getByRole('button', { name: new RegExp(`^${title}\\b`) }).click();
    };
    // From inside another chat: that one is left, and the failed one is not the current one.
    await pick('Talk 3');
    await expect(page.getByText('Answer of talk-3', { exact: true })).toBeVisible();
    await pick('Talk 2');
    await expect(failure).toBeVisible();
    await expect(page.getByText('Answer of talk-3', { exact: true })).toHaveCount(0);
    await ask(page, chat, 'A new idea', 0);
    expect((await chat.requests())[0].conversationId || '').toBe('');
    await expect(failure).toHaveCount(0);
    await chat.reply(0, { text: 'New answer.', conversationId: 'fresh-1' });
    await expect(page.getByText('New answer.', { exact: true })).toBeVisible();

    await pick('Talk 2');
    await failure.getByRole('button', { name: 'Try again' }).click();
    await expect(failure).toBeVisible();
    down = false;
    await failure.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByText('Answer of talk-2', { exact: true })).toBeVisible();
    await expect(failure).toHaveCount(0);
    await ask(page, chat, 'Go on', 1);
    expect((await chat.requests())[1].conversationId).toBe('talk-2');
  });

  test('the next step buttons under a reply run once, or go away', async ({ page }) => {
    const { chat } = await open(page);
    const actions = [{ id: 'create_book', label: 'Create it' }, { id: 'deny_generate_chapter', label: 'Not now' }];
    await ask(page, chat, 'A book about tides', 0);
    await chat.reply(0, { text: 'Here is a plan.', conversationId: 'plan-1', actionPrompt: 'Create this book?', actions });
    await expect(page.getByText('Create this book?', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Create it' }).dblclick();
    await chat.waitFor(2);
    await expect(page.getByRole('button', { name: 'Create it' })).toHaveCount(0);
    expect((await chat.requests())[1]).toMatchObject({ conversationId: 'plan-1', metadata: { source: 'dashboard', action: 'create_book' } });
    await chat.reply(1, { text: 'Second plan.', actions });
    await page.getByRole('button', { name: 'Not now' }).click();
    await expect(page.getByRole('button', { name: 'Not now' })).toHaveCount(0);
    await expect(page.getByText('Second plan.', { exact: true })).toBeVisible();
    expect(await chat.requests()).toHaveLength(2);
  });

  test('approval and choice cards send one answer, and a failed answer can be repeated', async ({ page }) => {
    const { chat } = await open(page);
    const answers = [];
    let release;
    let wait = new Promise((resolve) => { release = resolve; });
    let status = 500;
    await page.route('**/api/v1/e2e-answer', async (route) => {
      answers.push(route.request().postDataJSON());
      await wait;
      await route.fulfill(json({ message: status === 200 ? 'Book deleted for good.' : 'Try later' }, status));
    });
    await ask(page, chat, 'Delete the tide book', 0);
    await chat.send(0, 'approval', { ui: { cardType: 'APPROVAL_REQUIRED', payload: { id: 'a1', message: 'Delete Tide book?', operation: 'DELETE_BOOK' }, actions: [
      { id: 'approve', label: 'Approve', endpoint: 'api/v1/e2e-answer', bodyTemplate: { decision: 'yes', conversationId: '{{conversationId}}' } },
      { id: 'reject', label: 'Reject', endpoint: 'api/v1/e2e-answer' },
    ] } });
    await chat.reply(0, { text: 'Please confirm.', conversationId: 'cards-1' });
    await page.getByRole('button', { name: 'Approve' }).dblclick();
    await expect(page.getByRole('button', { name: 'Working...' })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Reject' })).toBeDisabled();
    release();
    await expect(page.getByText('Try later', { exact: true })).toBeVisible();
    status = 200;
    await page.getByRole('button', { name: 'Approve' }).click();
    await expect(page.getByText('Book deleted for good.', { exact: true }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: /Approve|Reject/ })).toHaveCount(0);
    expect(answers).toEqual([{ decision: 'yes', conversationId: 'cards-1' }, { decision: 'yes', conversationId: 'cards-1' }]);

    wait = new Promise((resolve) => { release = resolve; });
    await ask(page, chat, 'Pick a style', 1);
    await chat.send(1, 'human_in_loop', { planner: { type: 'human_in_loop', payload: { interactionId: 'i1', runId: 'r1', question: 'Which style?', options: ['Short', 'Long'], responsePath: 'api/v1/e2e-answer' } } });
    await chat.reply(1, { text: 'Choose one.' });
    await expect(page.getByText('Which style?', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Long' }).dblclick();
    await expect(page.getByRole('button', { name: 'Submitting...' })).toBeDisabled();
    release();
    await expect.poll(() => answers.length).toBe(3);
    expect(answers[2]).toMatchObject({ action: 'human_in_loop_response', interactionId: 'i1', runId: 'r1', conversationId: 'cards-1', selectedIndex: 1 });
  });

  test('an approval sent twice shows one card, and its own heading replaces the internal names', async ({ page }) => {
    const { chat } = await open(page);
    const ui = {
      cardType: 'APPROVAL_REQUIRED',
      payload: { runId: 'movie.b1.m1', actionId: 'make:q1', bookId: 'b1', operation: 'MAKE_VIDEO', heading: 'Make this video?', message: 'Makes the clips and joins them. Uses no credits.' },
      actions: [{ id: 'approve', label: 'Approve', endpoint: 'api/v1/e2e-answer' }],
    };
    await ask(page, chat, 'Make the video', 0);
    await chat.send(0, 'final', { ui });
    await chat.reply(0, { text: 'The plan is ready.', ui });
    await expect(page.getByText('The plan is ready.', { exact: true })).toBeVisible();
    await expect(page.getByText('Make this video?', { exact: true })).toHaveCount(1);
    await expect(page.getByRole('button', { name: 'Approve' })).toHaveCount(1);
    await expect(page.getByText('Makes the clips and joins them. Uses no credits.', { exact: true })).toBeVisible();
    await expect(page.getByText(/MAKE_VIDEO|Operation/)).toHaveCount(0);
  });

  test('research keeps the attached file, a normal message takes it along', async ({ page }) => {
    const { chat } = await open(page);
    const links = [];
    await page.route('**/api/v1/accounts/smoke-personal/upload', (route) => route.fulfill(json({ id: 'file-1', name: 'notes.md', documentType: 'MARKDOWN', mimeType: 'text/markdown', sizeBytes: 10, status: 'READY' }, 201)));
    await page.route('**/api/v1/accounts/smoke-personal/files/file-1/references', (route) => { links.push(route.request().postDataJSON()); return route.fulfill(json({})); });
    await page.getByLabel('Choose files').setInputFiles({ name: 'notes.md', mimeType: 'text/markdown', buffer: Buffer.from('# Notes') });
    const attached = page.getByRole('button', { name: 'Remove notes.md' });
    await expect(attached).toBeVisible();
    await page.getByRole('button', { name: 'Research online' }).click();
    await ask(page, chat, 'Find tide tables', 0);
    await chat.reply(0, { route: 'RESEARCH', conversationId: 'files-1', research: { answer: 'Tables found.', sources: [], citations: [] } });
    await expect(page.getByRole('region', { name: 'Web research result' })).toContainText('Tables found.');
    await expect(attached).toBeVisible();
    expect(links).toEqual([]);

    await ask(page, chat, 'Use my notes', 1);
    await expect(attached).toHaveCount(0);
    await expect(page.getByText('Saved for future processing. Aira has not read these files.')).toBeVisible();
    await chat.reply(1, { text: 'Noted.', conversationId: 'files-1' });
    await expect.poll(() => links.length).toBe(1);
    expect(links[0]).toEqual({ type: 'conversation', conversationId: 'files-1' });
  });

  test('a prompt handed over from the home page is sent once, and not again on refresh', async ({ page }) => {
    const { chat } = await open(page);
    await page.evaluate(() => window.history.replaceState({ usr: { prompt: 'From the home page' }, key: 'e2e', idx: 0 }, '', '/dashboard'));
    await page.reload();
    await chat.waitFor(1);
    expect((await chat.requests())[0].message).toBe('From the home page');
    await chat.reply(0, { text: 'Hello from home.' });
    await expect(page.getByText('Hello from home.', { exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('heading', { name: 'What do you want to create?' })).toBeVisible();
    expect(await chat.requests()).toEqual([]);
  });

  test('an enterprise workspace chooses a knowledge collection, a personal one does not', async ({ page }) => {
    const { chat } = await open(page, { path: `/v2/enterprise-home?accountId=${TEAM}`, enterprise: true });
    await page.route(/\/knowledge-groups(\?.*)?$/, (route) => route.fulfill(json({ items: [{ id: 'hr', name: 'HR policies', createdAt: '2026-11-14T09:00:00Z' }], page: { number: 1, size: 100, totalItems: 1, totalPages: 1 } })));
    await page.reload();
    const picker = page.getByTestId('dashboard-knowledge-collection');
    await expect(picker).toHaveText('All collections');
    await ask(page, chat, 'How much leave?', 0);
    expect((await chat.requests())[0]).toMatchObject({ workspaceAccountId: TEAM });
    expect((await chat.requests())[0].workspaceGroupId).toBeUndefined();
    await chat.reply(0, { text: 'Twenty days.' });
    await picker.click();
    await page.getByRole('menuitem', { name: 'HR policies' }).click();
    await expect(picker).toHaveText('HR policies');
    await ask(page, chat, 'And sick leave?', 1);
    expect((await chat.requests())[1]).toMatchObject({ workspaceAccountId: TEAM, workspaceGroupId: 'hr' });
  });

  test('a personal free plan has no collections and a locked Talk view', async ({ page }) => {
    await writeDoc(`users/${uid}`, profile('free'));
    await open(page);
    await expect(page.getByTestId('dashboard-knowledge-collection')).toHaveCount(0);
    const talk = page.getByRole('tab', { name: /Voice conversations are available on Creator\+ plans/ });
    await expect(talk).toBeDisabled();
    await expect(page.getByRole('tab', { name: 'Chat view' })).toHaveAttribute('aria-selected', 'true');
  });
});
