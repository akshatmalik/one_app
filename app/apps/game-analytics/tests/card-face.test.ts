import test from 'node:test';
import assert from 'node:assert/strict';
import type { GameWithMetrics } from '../hooks/useAnalytics';
import { cardFace, cardSwipe } from '../lib/card-face';

const today = '2026-06-01';
const game = { status: 'In Progress', totalHours: 3, expectedHours: 12 } as GameWithMetrics;

test('estimated progress never claims an unfinished game is complete', () => {
  assert.equal(cardFace(game, today).progress, 25);
  assert.equal(cardFace({...game, totalHours: 12}, today).progress, null);
  assert.equal(cardFace({...game, status:'Completed'}, today).progress, 100);
});
test('card actions respect deferrals and ownership', () => {
  assert.equal(cardFace({...game, playNotBefore:'2026-06-02'}, today).actions, 'deferred');
  assert.equal(cardFace({...game, playNotBefore:today}, today).actions, 'playing');
  assert.equal(cardFace({...game, status:'Wishlist'}, today).actions, 'purchase');
});

test('remaining sessions need at least two real logs, ignoring future sessions', () => {
  const logs = [today, '2026-05-31', '2027-01-01'].map((date, i) => ({ id:String(i), date, hours:i+1 }));
  assert.equal(cardFace({...game, playLogs:logs}, today).sessionsLeft, 6);
  assert.equal(cardFace({...game, playLogs:logs.slice(1)}, today).sessionsLeft, null);
});

test('vertical scroll and small movements do not trigger card actions', () => {
  assert.equal(cardSwipe(90, 70, true), null);
  assert.equal(cardSwipe(20, 5, true), null);
  assert.equal(cardSwipe(90, 5, true), 'log');
  assert.equal(cardSwipe(-90, 5, true), 'flip');
  assert.equal(cardSwipe(90, 5, false), 'flip');
});
