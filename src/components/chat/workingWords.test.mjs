import assert from 'node:assert/strict';
import test from 'node:test';
import { WORKING_WORDS, nextWorkingWord } from './workingWords.js';

test('the list starts with Thinking and has no word twice', () => {
  assert.equal(WORKING_WORDS[0], 'Thinking');
  assert.equal(new Set(WORKING_WORDS).size, WORKING_WORDS.length);
});

test('the next word is from the list and never the one on screen', () => {
  for (const current of WORKING_WORDS) {
    for (const random of [0, 0.5, 0.999]) {
      const next = nextWorkingWord(current, WORKING_WORDS, () => random);
      assert.ok(WORKING_WORDS.includes(next));
      assert.notEqual(next, current);
    }
  }
  assert.equal(nextWorkingWord('Only', ['Only']), 'Only');
});
