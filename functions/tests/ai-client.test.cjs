const assert = require('node:assert/strict');
const http = require('node:http');
const { after, before, beforeEach, test } = require('node:test');

let server;
let aiClient;
const requests = [];

before(async () => {
  server = http.createServer((request, response) => {
    let body = '';
    request.on('data', (chunk) => { body += chunk; });
    request.on('end', () => {
      requests.push(JSON.parse(body));
      response.setHeader('content-type', 'application/json');
      response.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: 'Rewritten.' } }] }));
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  process.env.OPENAI_API_KEY = 'test-key';
  process.env.OPENAI_BASE_URL = `http://127.0.0.1:${server.address().port}/v1`;
  aiClient = require('../utils/aiClient');
});

beforeEach(() => {
  requests.length = 0;
  delete process.env.OPENAI_MODEL;
});

after(() => server.close());

test('sends the parameters gpt-6-luna accepts', async () => {
  assert.equal(await aiClient.callAI('Rewrite this.', { maxTokens: 300, temperature: 0.7 }), 'Rewritten.');
  assert.deepEqual(requests, [{
    model: 'gpt-6-luna',
    messages: [{ role: 'user', content: 'Rewrite this.' }],
    max_completion_tokens: 300,
    reasoning_effort: 'none',
    temperature: 0.7,
  }]);
});

test('does not use a retired model that the environment still names', async () => {
  for (const retired of ['gpt-4o', 'gpt-4o-mini', 'gpt-4.1', 'gpt-4.1-mini', '']) {
    process.env.OPENAI_MODEL = retired;
    assert.equal(aiClient.activeModelName(), 'gpt-6-luna');
  }
  await aiClient.callAI('Rewrite this.');
  assert.equal(requests[0].model, 'gpt-6-luna');
});

test('calls and usage records name the same configured model', async () => {
  process.env.OPENAI_MODEL = 'gpt-6.2-sol';
  await aiClient.callAI('Rewrite this.');
  assert.equal(requests[0].model, 'gpt-6.2-sol');
  assert.equal(aiClient.activeModelName(), 'gpt-6.2-sol');
});
