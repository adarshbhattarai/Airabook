import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const { hosting } = JSON.parse(readFileSync(new URL('../firebase.json', import.meta.url), 'utf8'));

// A page kept from before a deploy asks for scripts and styles that the deploy removed.
test('browsers check for a new page on every visit', () => {
  const rule = hosting.headers.find(({ source }) => source === '!/assets/**');
  assert.deepEqual(rule.headers, [{ key: 'Cache-Control', value: 'no-cache' }]);
});

test('a missing script or style is not answered with the app page', () => {
  const pages = hosting.rewrites.filter(({ destination }) => destination === '/index.html');
  assert.deepEqual(pages.map(({ source }) => source), ['!/assets/**']);
});
