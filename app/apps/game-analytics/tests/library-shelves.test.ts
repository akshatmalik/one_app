import test from 'node:test';
import assert from 'node:assert/strict';
import type { GameWithMetrics } from '../hooks/useAnalytics';
import { compileShelf, readPins } from '../lib/library-shelves';

const today = '2026-12-22';
function match(query: string, patch: Partial<GameWithMetrics> = {}) {
  return compileShelf(query, today).match({
    status: 'Not Started', name: 'Voyage', genre: 'RPG', platform: 'PS5',
    expectedHours: 9, totalHours: 0, rating: 0, ...patch,
  } as GameWithMetrics);
}

test('combines literal platform, plural genre, status, and estimated time filters', () => {
  const query = 'Show me unplayed RPGs on PS5 under 10 hours';
  assert.equal(match(query), true);
  assert.equal(match(query, { platform: 'PC' }), false);
  assert.equal(match(query, { status: 'Completed' }), false);
  assert.equal(match(query, { expectedHours: undefined }), false);
  assert.equal(match(query, { expectedHours: 10 }), false);
});

test('separates time played from remaining time and excludes finished games', () => {
  const game = { totalHours: 7, status: 'In Progress' as const };
  assert.equal(match('Games I can finish in under 3 hours', game), true);
  assert.equal(match('Under 3 hours played', game), false);
  assert.equal(match('Played at least 7h', game), true);
  assert.equal(match('under 3 hours left', { ...game, status: 'Completed' }), false);
});

test('combines score and calendar recency without assuming log order', () => {
  const game = { rating: 8, playLogs: [{ id: 'a', date: '2026-11-22', hours: 2 }] };
  const query = 'rated 8+ not played in 30 days';
  assert.equal(match(query, game), true);
  assert.equal(match(query, { ...game, rating: 7.9 }), false);
  assert.equal(match(query, { ...game, playLogs: [...game.playLogs, { id: 'b', date: today, hours: 1 }] }), false);
  assert.equal(match('rated above 8', game), false);
  assert.equal(match('rated at least 8', game), true);
});

test('only valid saved searches are restored and input stays literal', () => {
  assert.deepEqual(readPins('broken'), []);
  assert.deepEqual(readPins('[null, " ", "Owned", 42, "Owned"]'), ['Owned']);
  assert.equal(match('.*'), false);
  assert.equal(match('Completed and unrated', { status: 'Completed' }), true);
});
