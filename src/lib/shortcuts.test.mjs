import test from 'node:test';
import assert from 'node:assert/strict';
import { isShortcut } from './shortcuts.js';

const press = (extra) => ({ key: 'k', ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...extra });

test('a shortcut is Ctrl or Cmd with its key, also with Caps Lock on', () => {
  assert.equal(isShortcut(press({ ctrlKey: true }), 'k'), true);
  assert.equal(isShortcut(press({ metaKey: true, key: 'K' }), 'k'), true);
});

test('other keys with it, or none, are not the shortcut', () => {
  assert.equal(isShortcut(press(), 'k'), false);
  assert.equal(isShortcut(press({ ctrlKey: true, shiftKey: true }), 'k'), false);
  assert.equal(isShortcut(press({ ctrlKey: true, altKey: true }), 'k'), false);
  assert.equal(isShortcut(press({ ctrlKey: true, key: '.' }), 'k'), false);
});
