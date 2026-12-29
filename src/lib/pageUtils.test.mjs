import assert from 'node:assert/strict';
import test from 'node:test';

import { decodeHtmlEntities, stripHtml } from './pageUtils.js';

test('stripHtml decodes entities so imported page previews read naturally', () => {
  assert.equal(stripHtml('<p>In the Gita, it is said: &quot;A&#39;s&quot; &amp; more</p>'), 'In the Gita, it is said: "A\'s" & more');
});

test('stripHtml keeps a space where a line break or heading ended', () => {
  assert.equal(stripHtml('<h2>Page 16</h2><p>Willpower<br>In the world</p>'), 'Page 16 Willpower In the world');
  assert.equal(stripHtml('<h3>Title</h3><blockquote><p>Quote</p></blockquote>Next'), 'Title Quote Next');
});

test('stripHtml does not turn decoded text back into markup', () => {
  assert.equal(stripHtml('<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>'), '<script>alert(1)</script>');
});

test('decodeHtmlEntities leaves unknown or invalid references alone', () => {
  assert.equal(decodeHtmlEntities('&bogus; &#0; &#x1F600;'), '&bogus; &#0; 😀');
});
