import assert from 'node:assert/strict';
import test from 'node:test';
import { cardInsight } from '../lib/card-insight';
import type { GameWithMetrics } from '../hooks/useAnalytics';

const today = '2026-03-02';
const game = { id: 'a', status: 'In Progress', totalHours: 4, hours: 4, price: 20 } as GameWithMetrics;

test('play dates outrank cached advice until the first eligible day', () => {
  const deferred = { ...game, playNotBefore: '2026-03-03' };
  assert.equal(cardInsight(deferred, [], today, 'Play now'), 'Play from Mar 3, 2026');
  assert.equal(cardInsight(deferred, [], '2026-03-03', ' Play now '), 'Play now');
  assert.match(cardInsight(game, [game], today, ' '), /most played/);
});

test('a one-session finish estimate requires enough observed sessions', () => {
  const logs = [today, '2026-03-01', '2026-03-03'].map(date => ({ id: date, hours: 1, date }));
  const close = { ...game, playLogs: logs, expectedHours: 5 };
  assert.match(cardInsight(close, [], today, 'Other'), /Fits a typical session/);
  assert.equal(cardInsight({ ...close, playLogs: logs.slice(1) }, [], today, 'Other'), 'Other');
  assert.match(cardInsight({ ...close, expectedHours: 4 }, [], today), /estimate reached/);
});
