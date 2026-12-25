import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Game } from '../lib/types';
import { comparePeriods } from '../lib/period-insights';

const game: Game = {
  id: 'first', name: 'First', userId: 'local', createdAt: '', updatedAt: '',
  rating: 0, status: 'Completed', endDate: '2024-03-03', expectedHours: 8,
  datePurchased: '2024-03-01', price: 30, hours: 2,
  playLogs: [{ id: 'a', date: '2024-02-29', hours: 1 }, { id: 'b', date: '2024-03-01', hours: 3 }],
};

test('inclusive adjacent periods across leap day, with logged hours and total estimate error', () => {
  const comparison = comparePeriods([game], '2024-03-01', '2024-03-03')!;
  assert.equal(comparison.previous.start, '2024-02-27');
  assert.equal(comparison.previous.end, '2024-02-29');
  assert.equal(comparison.previous.totals.hours, 1);
  assert.equal(comparison.previous.totals.error, null);
  assert.equal(comparison.current.totals.hours, 3);
  assert.equal(comparison.current.totals.cost, 10);
  assert.equal(comparison.current.totals.error, 2);
});

test('exclude wishlists, later logs and free games from purchase cost', () => {
  const comparison = comparePeriods([game,
    { ...game, id: 'free', acquiredFree: true },
    { ...game, id: 'wish', status: 'Wishlist' },
    { ...game, id: 'later', playLogs: [{ id: 'c', date: '2024-04-01', hours: 8 }] },
  ], '2024-03-01', '2024-03-03')!;
  assert.equal(comparison.current.totals.cost, 20);
  assert.equal(comparison.current.totals.unused, 30);
  assert.deepEqual(comparison.current.evidence.unused.map(r => r.id), ['later']);
});

test('reject invalid ranges, avoid claiming free play when there is no evidence', () => {
  assert.equal(comparePeriods([], '2024-04-01', '2024-03-01'), null);
  assert.equal(comparePeriods([], '', '2024-03-01'), null);
  assert.equal(comparePeriods([], '2024-03-01', '2024-03-01')!.current.totals.cost, null);
});
