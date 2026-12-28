import { test, expect } from '@playwright/test';

const accountId = '00000000-0000-0000-0000-000000000010';
const blue = '#224DAB';
const green = '#176348';

const initialSettings = () => ({
  configuration: {
    instructions: 'Help visitors plan Gurkha trips.',
    collectionIds: [],
    tools: [],
    skills: [],
    style: { title: 'Gurkha Encounters', welcomeMessage: 'Namaste! How can we help?', primaryColor: blue },
    fallback: { showContact: false, contactText: null, phoneNumber: null },
  },
  published: { publicationId: 'publication-1', publishedAt: '2026-12-01T12:00:00Z', approvedSourceCount: 1 },
});

const passed = { id: 'result-1', position: 1, question: 'How many days is the trek?', expectedBehavior: 'ANSWER', expectedAnswer: '4 to 6 days', actualAnswer: 'It takes four to six days. [Trek guide.pdf, page 2]', sources: [{ label: 'Trek guide.pdf, page 2' }], fallback: false, verdict: 'PASS', reason: 'Gives the same number of days.' };
const failed = { id: 'result-2', position: 2, question: 'What is the best season?', expectedBehavior: 'ANSWER', expectedAnswer: 'Autumn', actualAnswer: 'Winter is best. [Trek guide.pdf, page 5]', sources: [{ label: 'Trek guide.pdf, page 5' }], fallback: false, verdict: 'FAIL', reason: 'Says winter, but autumn was expected.' };
const errored = { id: 'result-3', position: 3, question: 'What is the capital of France?', expectedBehavior: 'NO_ANSWER', expectedAnswer: null, actualAnswer: null, sources: [], fallback: null, verdict: 'ERROR', reason: 'The chatbot could not reply to this question. Run the test again later.' };
const trekQuestions = () => [passed, failed, errored].map(({ question, expectedBehavior, expectedAnswer }, index) => ({ id: `question-${index + 1}`, question, expectedBehavior, expectedAnswer }));

function testRun({ results = [], ...run }) {
  const count = (verdict) => results.filter((item) => item.verdict === verdict).length;
  return {
    status: 'DONE', model: 'gpt-4o-mini', approvedSourceCount: 2, total: 3, completed: results.length,
    passed: count('PASS'), failed: count('FAIL'), errors: count('ERROR'),
    createdAt: '2026-12-23T09:00:00Z', startedAt: null, finishedAt: null, ...run, results,
  };
}

const summaryOf = ({ results: _results, ...summary }) => summary;

function previewFrameHtml() {
  return `<!doctype html><html><body><main>
    <h1 id="preview-title"></h1><p id="preview-welcome"></p>
    <label>Ask a preview question <textarea aria-label="Ask a preview question"></textarea></label>
    <button type="button" id="send-preview">Send preview question</button>
    <div id="preview-replies" aria-live="polite"></div>
    <ul id="preview-sources" aria-label="Sources"></ul>
    <div id="preview-contact" aria-label="Contact information"></div>
    <p id="preview-error" role="status"></p>
  </main><script>
    const query = new URLSearchParams(location.search);
    const instanceId = query.get('instanceId');
    const parentOrigin = query.get('parentOrigin');
    let config = {};
    const send = (type, payload = {}) => parent.postMessage({namespace:'airabook-widget',version:1,instanceId,type,payload}, parentOrigin);
    const apply = () => {
      document.querySelector('#preview-title').textContent = config.header?.title || '';
      document.querySelector('#preview-welcome').textContent = config.welcomeMessage || '';
      document.documentElement.style.setProperty('--accent', config.theme?.primaryColor || '');
    };
    window.addEventListener('message', (event) => {
      if (event.source !== parent || event.origin !== parentOrigin) return;
      const message = event.data;
      if (!message || message.namespace !== 'airabook-widget' || message.version !== 1 || message.instanceId !== instanceId) return;
      if (message.type === 'init' || message.type === 'config') {
        config = message.payload?.config || config; apply();
        if (message.type === 'init') send('ready');
      }
      if (message.type === 'preview-reply') {
        document.querySelector('#preview-error').textContent = '';
        const reply = message.payload?.reply || {};
        document.querySelector('#preview-replies').textContent = reply.text || '';
        const sources = document.querySelector('#preview-sources');
        sources.replaceChildren();
        for (const source of reply.sources || []) {
          const item = document.createElement('li');
          item.textContent = source.label || '';
          sources.append(item);
        }
        const contact = document.querySelector('#preview-contact');
        contact.replaceChildren();
        if (reply.contact?.text) {
          const details = document.createElement('p');
          details.textContent = reply.contact.text;
          contact.append(details);
        }
        if (/^\\+[1-9]\\d{7,14}$/.test(reply.contact?.phoneNumber || '')) {
          const link = document.createElement('a');
          link.href = 'tel:' + reply.contact.phoneNumber;
          link.textContent = reply.contact.phoneNumber;
          contact.append(link);
        }
      }
      if (message.type === 'preview-error') document.querySelector('#preview-error').textContent = message.payload?.message || 'Preview error';
    });
    document.querySelector('#send-preview').addEventListener('click', () => send('preview-question', {
      message: document.querySelector('textarea').value, messageId: 'preview-message-1'
    }));
    send('ready');
  </script></body></html>`;
}

async function fixture(page, { role = 'OWNER', direct = false, loadFailures = [], testQuestions = [], testRuns = [] } = {}) {
  const state = {
    role,
    loadFailures: [...loadFailures],
    settings: initialSettings(),
    calls: [],
    previewRequests: [],
    testQuestions: [...testQuestions],
    testRuns: [...testRuns],
    testRunRequests: [],
    testFailures: [],
    publishRequests: [],
    publishMode: 'success',
    previewMode: 'supported',
    publishGate: null,
    releasePublish: null,
  };
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await page.route('**/src/context/AuthContext.jsx*', (route) => route.fulfill({
    contentType: 'text/javascript',
    body: `export const AuthProvider = ({children}) => children;
      export const useAuth = () => ({user:{uid:'website-agent-fixture'},appUser:{},billing:{creditBalance:0}});`,
  }));
  await page.route('**/src/lib/firebase.js*', (route) => route.fulfill({
    contentType: 'text/javascript',
    body: `export const auth = {currentUser:{getIdToken:async()=> 'fixture-token'}}; export const functions = {}; export const db = {}; export const storage = {};`,
  }));
  await page.route('**/widget-frame.html*', (route) => route.fulfill({ status: 200, contentType: 'text/html', body: previewFrameHtml() }));
  await page.route('**/api/v1/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    const method = request.method();
    const body = ['POST', 'PUT'].includes(method) ? request.postDataJSON() : null;
    const headers = request.headers();
    state.calls.push({ path, method, body, headers });
    const reply = (data, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) });

    if (path === '/api/v1/me') return reply({ user: { id: 'fixture-user', status: 'ACTIVE', systemRole: 'USER' }, accounts: [
      { id: accountId, type: 'ENTERPRISE', name: 'Gurkha Encounters', slug: 'gurkha', accountStatus: 'ACTIVE', membershipStatus: 'ACTIVE', role: state.role },
    ] });
    if (path === '/api/v1/enterpriseOnboardingRequest/mine') return reply({ items: [] });
    if (path.endsWith('/members') && method === 'GET') return reply([]);
    if (path.endsWith('/invitations') && method === 'GET') return reply([]);
    if (path === `/api/v1/accounts/${accountId}/knowledge-groups`) {
      return reply({ items: [{ id: 'collection-trekking', name: 'Trekking', description: 'Approved travel guides', createdAt: '2026-01-01T00:00:00Z' }], page: { number: 1, totalPages: 1 } });
    }
    if (path === `/api/v1/accounts/${accountId}/website-agent` && method === 'GET') {
      const failure = state.loadFailures.shift();
      if (failure) return reply(failure.body, failure.status);
      return reply(state.settings);
    }
    if (path === `/api/v1/accounts/${accountId}/website-agent/preview` && method === 'POST') {
      state.previewRequests.push({ body, headers });
      if (state.previewMode === 'error') return reply({ error: { code: 'AGENT_PREVIEW_UNAVAILABLE', message: 'Preview service is unavailable.' } }, 503);
      if (state.previewMode === 'fallback') return reply({
        text: 'I couldn’t verify that in the approved sources.', sources: [], fallback: true,
        contact: body.configuration.fallback.showContact ? {
          text: body.configuration.fallback.contactText,
          phoneNumber: body.configuration.fallback.phoneNumber?.replace(/[ ().-]/g, '') || null,
        } : null,
      });
      return reply({ text: 'The guide covers the route. [Mustang guide.pdf, page 3]', sources: [{ label: 'Mustang guide.pdf, page 3' }], fallback: false, contact: null });
    }
    if (path === `/api/v1/accounts/${accountId}/website-agent/publications` && method === 'POST') {
      state.publishRequests.push({ body, headers });
      if (state.publishGate) await state.publishGate;
      if (state.publishMode === 'conflict') {
        state.publishMode = 'success';
        state.settings = {
          configuration: { ...state.settings.configuration, instructions: 'Latest settings from another admin.' },
          published: { publicationId: 'publication-2', publishedAt: '2026-12-09T18:00:00Z', approvedSourceCount: 1 },
        };
        return reply({ error: { code: 'AGENT_PUBLICATION_CONFLICT', message: 'Another version was published. Reload the current settings before publishing again.' } }, 409);
      }
      if (state.publishMode === 'validation') {
        state.publishMode = 'success';
        return reply({ error: { code: 'INVALID_WEBSITE_AGENT_CONFIGURATION', message: 'Check the highlighted settings.', fields: [
          { path: 'configuration.fallback.phoneNumber', code: 'INVALID_PHONE_NUMBER', message: 'Enter a valid phone number with a country code.' },
        ] } }, 400);
      }
      if (state.publishMode === 'timeout-once') {
        state.publishMode = 'success';
        return reply({ error: { code: 'TEMPORARY_UNAVAILABLE', message: 'The publish result is unknown. Retry this request.' } }, 500);
      }
      state.settings = { configuration: body.configuration, published: { publicationId: 'publication-2', publishedAt: '2026-12-09T18:00:00Z', approvedSourceCount: body.configuration.collectionIds.length } };
      return reply(state.settings, 201);
    }
    if (path.includes('/website-agent/test-')) {
      const [resource, id] = path.split('/website-agent/')[1].split('/');
      const failure = state.testFailures.find((item) => item.method === method && item.resource === resource);
      if (failure) {
        state.testFailures = state.testFailures.filter((item) => item !== failure);
        return reply(failure.body, failure.status);
      }
      if (resource === 'test-questions') {
        if (method === 'GET') return reply({ limit: 50, questions: state.testQuestions });
        if (method === 'POST') {
          const saved = { id: `question-${state.testQuestions.length + 1}`, ...body };
          state.testQuestions.push(saved);
          return reply(saved, 201);
        }
        if (method === 'PUT') {
          state.testQuestions = state.testQuestions.map((item) => (item.id === id ? { id, ...body } : item));
          return reply({ id, ...body });
        }
        state.testQuestions = state.testQuestions.filter((item) => item.id !== id);
        return route.fulfill({ status: 204 });
      }
      if (method === 'POST') {
        state.testRunRequests.push(body);
        const run = testRun({ id: 'run-new', status: 'QUEUED', total: state.testQuestions.length, createdAt: '2026-12-24T09:00:00Z' });
        state.testRuns.unshift(run);
        return reply(summaryOf(run), 202);
      }
      if (!id) return reply({ runs: state.testRuns.map(summaryOf) });
      const run = state.testRuns.find((item) => item.id === id);
      return run ? reply(run) : reply({ error: { code: 'TEST_RUN_NOT_FOUND', message: 'This test run no longer exists.' } }, 404);
    }
    return reply({ error: { message: `Unhandled fixture endpoint: ${path}` } }, 500);
  });
  await page.goto(`/e2e/fixtures/websiteAgent.html?role=${role}&direct=${direct ? '1' : '0'}`);
  return { state, pageErrors };
}

const editorPath = (page) => page.getByRole('heading', { name: 'Chatbots', exact: true });
const preview = (page) => page.frameLocator('iframe[title="Chatbot Preview"]');

test('owners can configure both tabs and preview the current draft without opening a visitor session', async ({ page }) => {
  const { state, pageErrors } = await fixture(page);
  await expect(page.getByTestId('our-agent-sidebar-link')).toBeVisible();
  await page.getByTestId('our-agent-sidebar-link').click();
  await expect(editorPath(page)).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/v2/enterprise-home/our-agent\\?accountId=${accountId}`));
  await expect(page.getByLabel('Chatbot instructions')).toHaveValue('Help visitors plan Gurkha trips.');
  await expect(page.getByLabel('Select Trekking')).toBeVisible();

  await page.getByLabel('Chatbot instructions').fill('Use approved Gurkha travel guides and cite them.');
  await page.getByLabel('Select Trekking').check();
  await page.getByLabel('Show contact when the chatbot can’t answer').click();
  await page.getByLabel('Public contact details').fill('travel@example.test');
  await page.getByLabel('Public phone number').fill('+1 (202) 555-0148');
  await page.getByRole('tab', { name: 'Style' }).click();
  await expect(page.getByLabel('Chatbot title')).toHaveValue('Gurkha Encounters');
  await page.getByLabel('Chatbot title').fill('Gurkha Travel Assistant');
  await page.getByLabel('Welcome message').fill('Namaste! Ask about your trip.');

  const accent = page.getByRole('button', { name: 'Accent color' });
  await accent.click();
  await expect(page.getByRole('menuitemradio', { name: 'Green accent' })).toBeVisible();
  await page.keyboard.press('End');
  await expect(page.getByRole('menuitemradio', { name: 'Green accent' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(accent).toContainText('Green');
  await expect(preview(page).locator('#preview-title')).toHaveText('Gurkha Travel Assistant');
  await expect(preview(page).locator('#preview-welcome')).toHaveText('Namaste! Ask about your trip.');
  await page.getByRole('tab', { name: 'Configure' }).click();
  await expect(page.getByLabel('Chatbot instructions')).toHaveValue('Use approved Gurkha travel guides and cite them.');
  await expect(page.getByLabel('Select Trekking')).toBeChecked();
  await expect(page.getByLabel('Public contact details')).toHaveValue('travel@example.test');

  const widget = preview(page);
  await widget.getByLabel('Ask a preview question').fill('What does the Mustang guide cover?');
  await widget.getByRole('button', { name: 'Send preview question' }).click();
  await expect(widget.locator('#preview-replies')).toContainText('Mustang guide.pdf, page 3');
  expect(state.previewRequests).toHaveLength(1);
  expect(state.previewRequests[0].body).toMatchObject({
    message: 'What does the Mustang guide cover?',
    configuration: {
      instructions: 'Use approved Gurkha travel guides and cite them.',
      collectionIds: ['collection-trekking'],
      style: { title: 'Gurkha Travel Assistant', primaryColor: green },
      fallback: { showContact: true, contactText: 'travel@example.test', phoneNumber: '+1 (202) 555-0148' },
    },
  });
  expect(state.publishRequests).toHaveLength(0);
  expect(state.calls.some(({ path }) => path.includes('/campaign/engagements'))).toBe(false);
  expect(pageErrors).toEqual([]);
});

test('previews fallback contact only when enabled and shows preview service errors', async ({ page }) => {
  const { state } = await fixture(page, { direct: true });
  await expect(editorPath(page)).toBeVisible();
  state.previewMode = 'fallback';
  const widget = preview(page);
  await widget.getByLabel('Ask a preview question').fill('Could not find this in approved content.');
  await widget.getByRole('button', { name: 'Send preview question' }).click();
  await expect(widget.locator('#preview-replies')).toContainText('I couldn’t verify that in the approved sources.');
  await expect(widget.locator('#preview-sources li')).toHaveCount(0);
  await expect(widget.locator('#preview-contact')).toBeEmpty();

  await page.getByLabel('Show contact when the chatbot can’t answer').click();
  await page.getByLabel('Public contact details').fill('travel@example.test');
  await page.getByLabel('Public phone number').fill('+1 (202) 555-0148');
  await widget.getByLabel('Ask a preview question').fill('Try again with the public fallback.');
  await widget.getByRole('button', { name: 'Send preview question' }).click();
  await expect(widget.locator('#preview-contact')).toContainText('travel@example.test');
  await expect(widget.locator('#preview-contact a')).toHaveAttribute('href', 'tel:+12025550148');

  state.previewMode = 'error';
  await widget.getByLabel('Ask a preview question').fill('Preview provider failure.');
  await widget.getByRole('button', { name: 'Send preview question' }).click();
  await expect(widget.locator('#preview-error')).toContainText('Preview service is unavailable.');
});

test('starts the preview over and keeps the conversation in the large view', async ({ page }) => {
  const { state } = await fixture(page, { direct: true });
  const widget = preview(page);
  const ask = async (question) => {
    await widget.getByLabel('Ask a preview question').fill(question);
    await widget.getByRole('button', { name: 'Send preview question' }).click();
    await expect(widget.locator('#preview-replies')).not.toBeEmpty();
  };
  await page.getByLabel('Chatbot instructions').fill('Keep these instructions.');
  await ask('What does the Mustang guide cover?');

  await page.getByTestId('website-agent-preview-large').click();
  await expect(page.getByRole('dialog', { name: 'Chatbot preview, large view' })).toBeVisible();
  await expect(page.getByTestId('website-agent-preview-large-close')).toBeFocused();
  await expect(widget.locator('#preview-replies')).not.toBeEmpty();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByTestId('website-agent-preview-large')).toBeFocused();
  await expect(widget.locator('#preview-replies')).not.toBeEmpty();

  await page.getByTestId('website-agent-preview-start-over').click();
  await expect(widget.locator('#preview-replies')).toBeEmpty();
  await expect(page.getByLabel('Chatbot instructions')).toHaveValue('Keep these instructions.');
  await ask('And in winter?');
  expect(state.previewRequests).toHaveLength(2);
  expect(state.previewRequests[1].body.history || []).toEqual([]);
});

test('the preview starts small and is resized with the mouse and the keyboard', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await fixture(page, { direct: true });
  const line = page.getByTestId('website-agent-preview-resize');
  const panel = page.getByRole('region', { name: 'Preview', exact: true });
  const width = async () => Math.round((await panel.boundingBox()).width);
  await preview(page).getByLabel('Ask a preview question').fill('Still here');
  expect(await width()).toBe(432);

  const drag = async (distance) => {
    const box = await line.boundingBox();
    const x = box.x + box.width / 2;
    await page.mouse.move(x, 450);
    await page.mouse.down();
    await page.mouse.move(x + distance / 2, 450);
    await page.mouse.move(x + distance, 450);
    await page.mouse.up();
  };
  await drag(-150);
  expect(await width()).toBe(582);
  await expect(preview(page).getByLabel('Ask a preview question')).toHaveValue('Still here');
  // Back to the right, over the chat frame.
  await drag(100);
  expect(await width()).toBe(482);
  await drag(-1200);
  expect((await page.getByRole('region', { name: 'Chatbot settings' }).boundingBox()).width).toBeGreaterThanOrEqual(420);

  await line.focus();
  await page.keyboard.press('Home');
  expect(await width()).toBe(320);
  await page.keyboard.press('ArrowLeft');
  expect(await width()).toBe(344);
  expect(await page.evaluate(() => localStorage.getItem('airabook-chatbot-preview-width'))).toBe('344');
  await line.dblclick();
  expect(await width()).toBe(432);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(line).toBeHidden();
});

test('the chat keeps its proportion and fits at every size', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await fixture(page, { direct: true });
  const line = page.getByTestId('website-agent-preview-resize');
  const chat = page.getByTestId('website-agent-preview-window');
  const panel = page.getByRole('region', { name: 'Preview', exact: true });
  const check = async () => {
    const box = await chat.boundingBox();
    const outer = await panel.boundingBox();
    expect(box.width / box.height).toBeCloseTo(2 / 3, 2);
    const left = box.x - outer.x;
    const right = outer.x + outer.width - box.x - box.width;
    expect(Math.abs(left - right)).toBeLessThan(2);
    expect(Math.min(left, right)).toBeGreaterThanOrEqual(16);
    return box.width;
  };
  await expect(preview(page).getByLabel('Ask a preview question')).toBeVisible();
  await check();
  await line.focus();
  await page.keyboard.press('Home');
  const narrow = await check();
  await page.keyboard.press('End');
  expect(await check()).toBeGreaterThan(narrow);
  await page.getByTestId('website-agent-preview-large').click();
  const large = await chat.boundingBox();
  expect(large.width / large.height).toBeCloseTo(2 / 3, 2);
  expect(large.y + large.height).toBeLessThanOrEqual(900);
  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 390, height: 844 });
  await check();
});

test('the preview opens in the theme of the app', async ({ page }) => {
  await fixture(page, { direct: true });
  const frame = page.getByTestId('website-agent-preview-frame');
  await expect(frame).not.toHaveAttribute('src', /theme=/);
  await page.addInitScript(() => localStorage.setItem('airabook-theme', 'dark'));
  await fixture(page, { direct: true });
  await expect(frame).toHaveAttribute('src', /[?&]theme=dark(&|$)/);
  await expect(preview(page).locator('#preview-title')).toHaveText('Gurkha Encounters');
});

test('keeps the Agent Window usable on a narrow mobile viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await fixture(page, { direct: true });
  await expect(editorPath(page)).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Configure' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Publish', exact: true })).toBeVisible();
  await expect(page.getByTestId('website-agent-preview-frame')).toBeVisible();
  const dimensions = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    document: document.documentElement.scrollWidth,
    preview: document.querySelector('[data-testid="website-agent-preview-frame"]').getBoundingClientRect(),
  }));
  expect(dimensions.document).toBeLessThanOrEqual(dimensions.viewport);
  expect(dimensions.preview.width).toBeGreaterThan(240);
});

test('keeps Publish in view while the settings scroll and switches tabs with the arrow keys', async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 600 });
  await fixture(page, { direct: true });
  await page.getByRole('switch', { name: /contact/i }).scrollIntoViewIfNeeded();
  await page.getByTestId('website-agent-preview-frame').evaluate((element) => element.scrollIntoView({ block: 'end' }));
  await expect(page.getByLabel('Chatbot instructions')).not.toBeInViewport();
  await expect(page.getByRole('button', { name: 'Publish', exact: true })).toBeInViewport({ ratio: 1 });

  await page.getByRole('tab', { name: 'Configure' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('tab', { name: 'Style' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByLabel('Chatbot title')).toBeVisible();
});

test('publishes both tabs once with the previous version and reloads the normalized publication', async ({ page }) => {
  const { state } = await fixture(page, { direct: true });
  await expect(editorPath(page)).toBeVisible();
  await page.getByLabel('Chatbot instructions').fill('Publish the approved travel guidance.');
  await page.getByLabel('Select Trekking').check();
  await page.getByRole('tab', { name: 'Style' }).click();
  await page.getByLabel('Chatbot title').fill('Published Gurkha Agent');
  state.publishGate = new Promise((resolve) => { state.releasePublish = resolve; });
  const publish = page.getByRole('button', { name: 'Publish', exact: true });
  await publish.click();
  await expect.poll(() => state.publishRequests.length).toBe(1);
  try {
    const publishing = page.getByRole('button', { name: 'Publishing…', exact: true });
    await expect(publishing).toBeDisabled();
  } finally {
    state.releasePublish();
  }
  await expect(page.getByRole('button', { name: 'Publish', exact: true })).toBeEnabled();
  expect(state.publishRequests[0].headers['idempotency-key']).toMatch(/^[0-9a-f-]{36}$/i);
  expect(state.publishRequests[0].body.expectedPublicationId).toBe('publication-1');
  expect(state.publishRequests[0].body.configuration).toMatchObject({
    instructions: 'Publish the approved travel guidance.',
    collectionIds: ['collection-trekking'],
    style: { title: 'Published Gurkha Agent', primaryColor: blue },
  });
  await expect(page.locator('header [role="status"]')).toContainText('Your website agent has been published.');

  await page.goto('/e2e/fixtures/websiteAgent.html?role=OWNER&direct=1');
  await expect(page.getByLabel('Chatbot instructions')).toHaveValue('Publish the approved travel guidance.');
  await page.getByRole('tab', { name: 'Style' }).click();
  await expect(page.getByLabel('Chatbot title')).toHaveValue('Published Gurkha Agent');
  expect(state.calls.filter(({ path, method }) => path.endsWith('/website-agent') && method === 'GET')).toHaveLength(2);
});

test('keeps draft values and focuses a server validation error on the correct field', async ({ page }) => {
  const { state } = await fixture(page, { direct: true });
  await expect(editorPath(page)).toBeVisible();
  await page.getByLabel('Show contact when the chatbot can’t answer').click();
  await page.getByLabel('Public phone number').fill('not-a-phone');
  state.publishMode = 'validation';
  await page.getByRole('button', { name: 'Publish', exact: true }).click();
  const phone = page.getByLabel('Public phone number');
  await expect(phone).toBeFocused();
  await expect(page.getByRole('alert').filter({ hasText: 'Enter a valid phone number' })).toBeVisible();
  await expect(phone).toHaveValue('not-a-phone');
});

test('retries a timed-out publication with the original body and idempotency key', async ({ page }) => {
  const { state } = await fixture(page, { direct: true });
  await expect(editorPath(page)).toBeVisible();
  await page.getByLabel('Chatbot instructions').fill('Retry the same publication safely.');
  state.publishMode = 'timeout-once';
  await page.getByRole('button', { name: 'Publish', exact: true }).click();
  const retry = page.getByRole('button', { name: 'Retry Publish', exact: true });
  await expect(retry).toBeEnabled();
  await retry.click();
  await expect(page.locator('header [role="status"]')).toContainText('Your website agent has been published.');
  expect(state.publishRequests).toHaveLength(2);
  expect(state.publishRequests[1].headers['idempotency-key']).toBe(state.publishRequests[0].headers['idempotency-key']);
  expect(state.publishRequests[1].body).toEqual(state.publishRequests[0].body);
});

test('keeps edits visible on a stale publication conflict until the owner reloads', async ({ page }) => {
  const { state } = await fixture(page, { direct: true });
  await expect(editorPath(page)).toBeVisible();
  await page.getByLabel('Chatbot instructions').fill('Keep this draft while the conflict is shown.');
  state.publishMode = 'conflict';
  await page.getByRole('button', { name: 'Publish', exact: true }).click();
  const alert = page.getByRole('alert').filter({ hasText: 'Another version was published.' });
  await expect(alert).toBeVisible();
  await expect(page.getByLabel('Chatbot instructions')).toHaveValue('Keep this draft while the conflict is shown.');
  await alert.getByRole('button', { name: 'Reload latest settings' }).click();
  await expect(page.getByLabel('Chatbot instructions')).toHaveValue('Latest settings from another admin.');
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('hides Agent in the sidebar and denies direct editor access to a member', async ({ page }) => {
  await fixture(page, { role: 'MEMBER' });
  await expect(page.getByTestId('our-agent-sidebar-link')).toHaveCount(0);
  await page.goto('/e2e/fixtures/websiteAgent.html?role=MEMBER&direct=1');
  await expect(page.getByRole('heading', { name: 'Chatbots', exact: true })).toBeVisible();
  await expect(page.getByRole('alert')).toContainText('Only workspace owners and admins');
  await expect(page.getByLabel('Chatbot instructions')).toHaveCount(0);
});

test('a failed settings load shows a clear error with Retry instead of default settings', async ({ page }) => {
  const { state } = await fixture(page, { direct: true, loadFailures: [
    { status: 404, body: { status: 404, error: 'Not Found', path: `/api/v1/accounts/${accountId}/website-agent` } },
  ] });
  const problem = page.getByTestId('website-agent-load-error');
  await expect(problem).toContainText('Couldn’t load your chatbot settings');
  await expect(problem).toContainText('HTTP 404');
  await expect(page.getByLabel('Chatbot instructions')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Publish' })).toHaveCount(0);
  await problem.getByRole('button', { name: 'Retry' }).click();
  await expect(page.getByLabel('Chatbot instructions')).toHaveValue('Help visitors plan Gurkha trips.');
  expect(state.publishRequests).toHaveLength(0);
});

test('a workspace without chatbot support is told so without a Retry button', async ({ page }) => {
  await fixture(page, { direct: true, loadFailures: [
    { status: 404, body: { error: { code: 'WEBSITE_AGENT_WORKSPACE_NOT_FOUND', message: 'This workspace does not support a website agent.' } } },
  ] });
  const problem = page.getByTestId('website-agent-load-error');
  await expect(problem).toContainText('Chatbots aren’t available for this workspace');
  await expect(problem.getByRole('button', { name: 'Retry' })).toHaveCount(0);
});

const openTests = async (page) => {
  await page.getByRole('tab', { name: 'Test', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Test your chatbot' })).toBeVisible();
};

test('loads test questions only when the Test tab opens, and adds one from a suggestion', async ({ page }) => {
  const { state, pageErrors } = await fixture(page, { direct: true });
  await expect(editorPath(page)).toBeVisible();
  expect(state.calls.some(({ path }) => path.includes('/test-'))).toBe(false);
  await openTests(page);
  await expect(page.getByTestId('run-tests')).toBeDisabled();
  await page.getByTestId('test-suggestion').filter({ hasText: 'What services do you offer?' }).click();
  const dialog = page.getByTestId('test-question-dialog');
  await expect(dialog.getByTestId('test-question-input')).toHaveValue('What services do you offer?');
  await expect(dialog.getByTestId('test-answer-input')).toBeFocused();
  expect(state.testQuestions).toHaveLength(0);

  await dialog.getByTestId('test-question-save').click();
  await expect(dialog.getByRole('alert')).toHaveText('Enter the answer you expect.');
  await dialog.getByTestId('test-answer-input').fill('  Guided treks in Nepal  ');
  await dialog.getByTestId('test-question-save').click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId('test-question')).toContainText('Expected: Guided treks in Nepal');
  await expect(page.getByTestId('run-tests')).toBeEnabled();
  expect(state.testQuestions[0]).toMatchObject({ question: 'What services do you offer?', expectedBehavior: 'ANSWER', expectedAnswer: 'Guided treks in Nepal' });
  expect(pageErrors).toEqual([]);
});

test('edits a question, shows a server field error, and deletes only after confirming', async ({ page }) => {
  const { state } = await fixture(page, { direct: true, testQuestions: trekQuestions() });
  await openTests(page);
  await page.getByRole('button', { name: 'Edit “How many days is the trek?”' }).click();
  const dialog = page.getByTestId('test-question-dialog');
  await expect(dialog.getByTestId('test-answer-input')).toHaveValue('4 to 6 days');
  await dialog.getByTestId('test-question-input').fill('Helicopter price?');
  await dialog.getByRole('radio', { name: 'Say it can’t answer' }).check();
  await expect(dialog.getByTestId('test-answer-input')).toHaveCount(0);
  state.testFailures.push({ method: 'PUT', resource: 'test-questions', status: 400, body: { error: { code: 'INVALID_WEBSITE_AGENT_CONFIGURATION', message: 'Check the fields.', fields: [{ path: 'question', code: 'INVALID_LENGTH', message: 'Enter 1 to 4000 characters.' }] } } });
  await dialog.getByTestId('test-question-save').click();
  await expect(dialog.getByRole('alert')).toHaveText('Enter 1 to 4000 characters.');
  await expect(dialog.getByTestId('test-question-input')).toHaveValue('Helicopter price?');
  await dialog.getByTestId('test-question-save').click();
  await expect(page.getByTestId('test-question').first()).toContainText('Should say it can’t answer');
  expect(state.testQuestions[0]).toMatchObject({ question: 'Helicopter price?', expectedBehavior: 'NO_ANSWER', expectedAnswer: null });

  await page.getByRole('button', { name: 'Delete “Helicopter price?”' }).click();
  await page.getByTestId('test-question-delete-cancel').click();
  expect(state.testQuestions).toHaveLength(3);
  await page.getByRole('button', { name: 'Delete “Helicopter price?”' }).click();
  await page.getByTestId('test-question-delete-confirm').click();
  await expect(page.getByTestId('test-question')).toHaveCount(2);
  expect(state.publishRequests).toHaveLength(0);
});

test('runs the unpublished settings and follows progress to the scored results', async ({ page }) => {
  const { state, pageErrors } = await fixture(page, { direct: true, testQuestions: trekQuestions(), testRuns: [testRun({ id: 'run-old', results: [passed] })] });
  await page.getByLabel('Chatbot instructions').fill('Unpublished instructions.');
  await openTests(page);
  await page.getByTestId('run-tests').click();
  await expect(page.getByTestId('test-run-progress')).toContainText('Waiting to start');
  await expect(page.getByTestId('run-tests')).toBeDisabled();
  expect(state.testRunRequests).toHaveLength(1);
  expect(state.testRunRequests[0].configuration.instructions).toBe('Unpublished instructions.');
  expect(state.publishRequests).toHaveLength(0);

  const show = (run) => { state.testRuns = [testRun({ id: 'run-new', createdAt: '2026-12-24T09:00:00Z', ...run }), ...state.testRuns.slice(1)]; };
  show({ status: 'RUNNING', results: [passed] });
  await expect(page.getByTestId('test-run-progress')).toContainText('Asked 1 of 3 questions');
  await expect(page.getByTestId('test-result')).toHaveCount(1);
  show({ status: 'DONE', results: [passed, failed, errored] });
  await expect(page.getByTestId('test-run-summary')).toHaveText('Passed1Failed1Errors1');
  await expect(page.getByTestId('run-tests')).toBeEnabled();
  await expect(page.getByRole('status').filter({ hasText: 'Test finished. 1 of 3 passed.' })).toHaveCount(1);

  const wrong = page.getByTestId('test-result').filter({ hasText: 'What is the best season?' });
  await expect(wrong.getByText('Says winter, but autumn was expected.')).toBeVisible();
  await expect(wrong.getByText('Winter is best.')).toBeVisible();
  const right = page.getByTestId('test-result').filter({ hasText: 'How many days is the trek?' });
  await expect(right.getByText('It takes four to six days.')).toBeHidden();
  await right.locator('summary').click();
  await expect(right.getByText('Trek guide.pdf, page 2', { exact: true })).toBeVisible();

  await page.getByTestId('test-run-select').selectOption('run-old');
  await expect(page.getByTestId('test-result')).toHaveCount(1);
  const finishedCalls = state.calls.length;
  await page.waitForTimeout(2500);
  expect(state.calls.length).toBe(finishedCalls);
  expect(pageErrors).toEqual([]);
});

test('explains why a test could not start, stopped early or could not load', async ({ page }) => {
  const { state } = await fixture(page, { direct: true, testQuestions: trekQuestions(), testRuns: [testRun({ id: 'run-stopped', status: 'FAILED', results: [passed] })] });
  state.testFailures.push({ method: 'GET', resource: 'test-questions', status: 404, body: { status: 404, error: 'Not Found' } });
  await openTests(page);
  await expect(page.getByTestId('tests-load-error')).toContainText('Couldn’t load your chatbot tests');
  await page.getByTestId('tests-load-error').getByRole('button', { name: 'Retry' }).click();
  await expect(page.getByTestId('test-question')).toHaveCount(3);

  state.testFailures.push({ method: 'POST', resource: 'test-runs', status: 503, body: { error: { code: 'TEST_RUNS_UNAVAILABLE', message: 'Test runs are not available yet.' } } });
  await page.getByTestId('run-tests').click();
  await expect(page.getByRole('alert').filter({ hasText: 'Test runs are not available yet.' })).toBeVisible();
  await page.getByTestId('tests-view-results').click();
  await expect(page.getByRole('alert').filter({ hasText: 'This test stopped after 1 of 3 questions.' })).toBeVisible();
});

test('keeps the Test tab usable on a narrow mobile viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await fixture(page, { direct: true, testQuestions: trekQuestions(), testRuns: [testRun({ id: 'run-1', results: [passed, failed, errored] })] });
  await openTests(page);
  await expect(page.getByTestId('test-question')).toHaveCount(3);
  const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
  expect(await fits()).toBe(true);
  await page.getByTestId('tests-view-results').click();
  await expect(page.getByTestId('test-result')).toHaveCount(3);
  expect(await fits()).toBe(true);
});
