import test from 'node:test';
import assert from 'node:assert/strict';
import { recentPlaying, playHistory } from '../lib/continue-playing';
import type { GameWithMetrics } from '../hooks/useAnalytics';

const today = '2026-12-22';
const game = (id: string, changes: Partial<GameWithMetrics> = {}) => ({
  id, status: 'In Progress', updatedAt: today, totalHours: 2, ...changes,
} as GameWithMetrics);

test('recent playing shows three active games by session date with a start-date fallback', () => {
  const library = [
    game('old', { startDate: '2026-10-01' }),
    game('active', { playLogs: [{ id: 'a', date: today, hours: 0.25 }] }),
    game('started', { startDate: '2026-12-21' }),
    game('third', { startDate: '2026-11-03' }),
    game('done', { startDate: today, status: 'Completed' }),
    game('paused', { startDate: today, status: 'Pick Up Later' }),
  ];
  assert.deepEqual(recentPlaying(library, today).map(item => item.game.id), ['active', 'started', 'third']);
  assert.equal(library[0].id, 'old');
});

test('automatic history uses the last same-day session and excludes future logs', () => {
  const history = playHistory(game('history', { expectedHours: 4, playLogs: [
    { id: 'a', date: '2026-12-21', hours: 1.5 },
    { id: 'b', date: '2026-12-21', hours: 0.5 },
    { id: 'c', date: '2027-01-01', hours: 4 },
  ] }), today);
  assert.equal(history.recent, '30m yesterday');
  assert.equal(history.average, 1);
  assert.equal(history.progress, '2h played · ~2h left');
});

test('Continue Playing fills all three slots from eligible games and restores a deferred title on its date', () => {
  const library = [
    game('deferred', { startDate: today, playNotBefore: '2026-12-23' }),
    game('ready', { startDate: '2026-12-21', playNotBefore: today }),
    game('other'), game('third'),
  ];
  assert.deepEqual(recentPlaying(library, today).map(row => row.game.id), ['ready', 'other', 'third']);
  assert.equal(recentPlaying(library, '2026-12-23')[0].game.id, 'deferred');
});
