import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Game, PurchaseQueueEntry } from '../lib/types';
import { cardHistory, cardPrices } from '../lib/card-history';

const today = '2026-02-22';
test('history uses dated sessions for milestones and keeps manual hours and future logs out', () => {
  const game = { status: 'Completed', hours: 200, endDate: today, playLogs: [
    { id: 'b', date: today, hours: 4 }, { id: 'a', date: '2026-02-21', hours: 7 }, { id: 'c', date: '2026-02-25', hours: 80 },
  ] } as Game;
  const result = cardHistory(game, today);
  assert.deepEqual(result.events.map(e => e.label), ['First session', '10h logged', 'Last session', 'Finished']);
  assert.equal(result.average, 5.5);
  assert.equal(game.playLogs?.[0].id, 'b');
});

test('expired offers remain visible only in price history', () => {
  const entry = { offerEndsOn: today, currentPrice: 0, priceHistory: [{ date: today, price: 0 }] } as PurchaseQueueEntry;
  assert.equal(cardPrices(entry, today).price, 0);
  const expired = cardPrices(entry, '2026-02-23');
  assert.equal(expired.price, undefined);
  assert.equal(expired.history.length, 1);
});
