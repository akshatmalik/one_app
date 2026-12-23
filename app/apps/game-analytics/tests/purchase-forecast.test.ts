import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Game, PurchaseQueueEntry } from '../lib/types';
import { purchaseForecast } from '../lib/purchase-forecast';
import { forecastWindows, isSaleWindow } from '../lib/sale-windows';

const today = new Date(2026, 11, 21);
const game: Game = {
  id: 'owned', userId: 'local', name: 'Owned', status: 'In Progress', expectedHours: 16,
  price: 0, rating: 0, hours: 4, createdAt: '', updatedAt: '',
  playLogs: [{ id: '1', date: '2026-12-21', hours: 2 }],
};
const buy: PurchaseQueueEntry = {
  id: 'buy', userId: 'local', gameName: 'Buy', priority: 1, intent: 'committed',
  isDayOneBuy: false, currentPrice: 20, targetPrice: 20, purchased: false,
  createdAt: '', updatedAt: '', addedAt: '',
};
const args = {
  today, target: new Date(2027, 0, 18), weeklyHours: 7, games: [game], queue: [game],
  watchEntries: [buy], availableBudget: 20,
};

test('sale estimates cross New Year and saved dates take precedence', () => {
  const custom = { name: 'Spring sale', start: '2027-03-20', end: '2027-03-26' };
  const windows = forecastWindows(today, [custom]);
  assert.equal(windows[0].end, '2027-01-03');
  assert.deepEqual(windows[1], { ...custom, estimated: false });
  assert.equal(isSaleWindow(custom), true);
  assert.equal(isSaleWindow({ ...custom, end: '2027-03-19' }), false);
  assert.equal(isSaleWindow({ ...custom, start: '2027-02-30' }), false);
});

test('queue hours, games needed and budget change across paces', () => {
  const result = purchaseForecast(args);
  assert.equal(result.queueHours, 10);
  assert.equal(result.gap, 18);
  assert.equal(result.needed, 1);
  assert.equal(result.spend, 20);
  assert.equal(result.remaining, 0);
  assert.equal(purchaseForecast({ ...args, weeklyHours: 2 }).picks.length, 0);
  assert.equal(purchaseForecast({ ...args, weeklyHours: 14 }).needed, 3);
  assert.equal(purchaseForecast({ ...args, availableBudget: 19 }).spend, 0);
});

test('prioritize deadlines, skip overpriced, expired, unreleased and deferred games', () => {
  const result = purchaseForecast({ ...args, watchEntries: [
    buy, { ...buy, id: 'later', releaseDate: '2027-02-01' },
    { ...buy, id: 'expired', offerEndsOn: '2026-12-20' },
    { ...buy, id: 'high', currentPrice: 21 },
    { ...buy, id: 'maybe', intent: 'maybe' },
    { ...buy, id: 'soon', priority: 3, buyByDate: '2026-12-24' },
  ] });
  assert.deepEqual(result.picks.map(p => p.entry.id), ['soon']);
  assert.equal(result.wait.length, 5);
});

test('exclude wishlisted and finished games from owned coverage', () => {
  const list: Game[] = [{ ...game, status: 'Wishlist' }, { ...game, id: 'done', status: 'Completed' }];
  const result = purchaseForecast({ ...args, queue: list, games: [...list, { ...game, id: 'other' }] });
  assert.equal(result.queueHours, 0);
  assert.equal(result.backlogHours, 10);
});

test('a deferred queue cannot cover earlier days even with a long game behind it', () => {
  const later = { ...game, id: 'later', playNotBefore: '2027-01-05' };
  const last = { ...game, id: 'last', expectedHours: 50 };
  const queue = [game, later, last];
  const result = purchaseForecast({ ...args, queue, games: queue });
  assert.equal(result.gap, 5);
  assert.equal(result.queueEnd.getTime(), new Date(2026, 11, 31).getTime());
  assert.equal(result.picks[0].playOn.getTime(), result.queueEnd.getTime());
  assert.equal(result.remaining, 0);
  assert.deepEqual(result.unlocks.map(u => u.date), ['2027-01-05', '2027-01-05']);
});
