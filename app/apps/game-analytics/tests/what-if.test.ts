import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Game } from '../lib/types';
import { buildPlaythroughTimeline, addDays, gameForecast } from '../lib/timeline-estimator';
import { compareQueue, fullQueueOrder, parseSuggestion, shortestFirst } from '../lib/what-if';

const game = (id: string, queuePosition: number, expectedHours: number): Game => ({
  id, name: id, queuePosition, hours: 0, expectedHours, status: 'Not Started',
  price: 0, rating: 0, userId: 'local', createdAt: '', updatedAt: '',
});
const today = new Date(2026, 0, 1);
const games: Game[] = [
  { ...game('long', 1, 25), hours: 2, playLogs: [{ id: 's', date: '2025-12-31', hours: 3 }] },
  game('short', 3, 4),
  game('medium', 5, 6),
];
const timeline = buildPlaythroughTimeline(games, 7, today, games);
const ids = games.map(g => g.id);

test('shortest first uses remaining hours and counts games finished on the target date', () => {
  const order = shortestFirst(timeline);
  const result = compareQueue(timeline, order, 7, today, games, addDays(today, 10));
  assert.deepEqual(order, ['short', 'medium', 'long']);
  assert.equal(result.currentCount, 0);
  assert.equal(result.previewCount, 2);
  assert.deepEqual(result.rows.map(row => row.shift), [-20, -20, 10]);
  assert.deepEqual(timeline.map(row => row.game.id), ids);
});

test('a faster preview pace changes dates even if order stays the same', () => {
  const result = compareQueue(timeline, ids, 14, today, games, addDays(today, 15));
  assert.equal(result.currentCount, 0);
  assert.equal(result.previewCount, 3);
  assert.deepEqual(result.rows.map(row => row.shift), [-10, -12, -15]);
});

test('apply preserves hidden and finished slots and never adds unqueued games', () => {
  const library: Game[] = [
    ...games,
    { ...game('done', 2, 2), status: 'Completed' },
    { ...game('dropped', 4, 3), status: 'Abandoned' },
    { ...game('owned', 0, 1), queuePosition: undefined },
    game('hidden', 6, 3),
  ];
  assert.deepEqual(fullQueueOrder(library, ids, shortestFirst(timeline)),
    ['short', 'done', 'medium', 'dropped', 'long', 'hidden']);
  assert.throws(() => fullQueueOrder(library, ids, ['done', 'short', 'long']));
  assert.throws(() => fullQueueOrder(library.slice(1), ids, ids));
  assert.throws(() => fullQueueOrder(library, [...ids].reverse(), ids));
});

test('AI suggestions require a complete permutation and an explanation', () => {
  const suggestion = { order: [...ids].reverse(), reason: 'Start smaller.' };
  assert.deepEqual(parseSuggestion('```json\n' + JSON.stringify(suggestion) + '\n```', ids), suggestion);
  for (const order of [['long', 'short'], ['long', 'short', 'short'], ['long', 'short', 'fake'], [1, 2, 3]]) {
    assert.equal(parseSuggestion(JSON.stringify({ ...suggestion, order }), ids), null);
  }
  assert.equal(parseSuggestion(JSON.stringify({ order: ids }), ids), null);
  assert.equal(parseSuggestion('bad response', ids), null);
});

test('game forecast includes queue wait, remaining hours and the next game’s earliest date', () => {
  const queue = [games[0], games[1], { ...games[2], playNotBefore: '2026-02-10' }];
  const rows = buildPlaythroughTimeline(queue, 7, today, queue);
  const forecast = gameForecast(games[1], rows, 7, today, queue);
  assert.equal(forecast?.estimatedStart, '2026-01-21');
  assert.equal(forecast?.estimatedFinish, '2026-01-25');
  assert.deepEqual(forecast?.next, { name: 'medium', start: '2026-02-10' });
});

test('standalone forecasts have no successor and never predict completion from exhausted hours', () => {
  const solo = gameForecast(games[1], [], 7, today, games);
  assert.equal(solo?.estimatedFinish, '2026-01-05');
  assert.equal(solo?.queued, false);
  assert.equal(solo?.next, null);
  assert.equal(gameForecast({ ...games[1], hours: 5 }, [], 7, today, games)?.estimatedFinish, null);
  assert.equal(gameForecast({ ...games[1], status: 'Wishlist' }, [], 7, today, games), null);
});
