import { test } from 'node:test';
import assert from 'node:assert/strict';
import { recapChapter } from '../lib/recap-chapter';

test('short recaps use reader-facing names while annual chapter titles keep their punctuation', () => {
  assert.equal(recapChapter('top-game', 0), 'Top game');
  assert.equal(recapChapter('ai-opening', 3), 'AI introduction');
  assert.equal(recapChapter('Race to #1', 4), 'Race to #1');
  assert.equal(recapChapter('Private memories', 5), 'Private memories');
  assert.equal(recapChapter(null, 6), 'Chapter 7');
});
