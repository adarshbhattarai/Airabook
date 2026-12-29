import test from 'node:test';
import assert from 'node:assert/strict';
import { axisTicks, featureName, formatBytes, formatDay, formatUsd, lastDays } from './usageReport.js';

test('small costs stay visible', () => {
  assert.equal(formatUsd(0), '$0.00');
  assert.equal(formatUsd(0.00001), '<$0.0001');
  assert.equal(formatUsd(0.0123), '$0.0123');
  assert.equal(formatUsd(1234.5), '$1,234.50');
});

test('unknown features get a readable name', () => {
  assert.equal(featureName('website_agent'), 'Website chatbot');
  assert.equal(featureName('new_thing'), 'New thing');
  assert.equal(featureName(null), 'Unknown');
});

test('ranges count UTC days and include today', () => {
  assert.deepEqual(lastDays(7, new Date('2026-12-24T23:30:00Z')), { from: '2026-12-18', to: '2026-12-24' });
  assert.equal(formatDay('2026-12-01'), 'Dec 1');
});

test('axis and sizes', () => {
  assert.deepEqual(axisTicks(3.2), [0, 2, 4]);
  assert.deepEqual(axisTicks(0), [0, 1]);
  assert.ok(axisTicks(0.07).at(-1) >= 0.07);
  assert.equal(formatBytes(1536), '1.5 KB');
  assert.equal(formatBytes(0), '0 B');
});
