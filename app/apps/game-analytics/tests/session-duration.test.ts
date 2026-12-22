import test from 'node:test';
import assert from 'node:assert/strict';
import { formatSessionDuration, sessionHours } from '../lib/session-duration';

test('short sessions round-trip to hours and back without rounding to six-minute increments', () => {
  assert.equal(sessionHours(0, 1), 1 / 3600);
  assert.equal(sessionHours(5), 5 / 60);
  assert.equal(formatSessionDuration(sessionHours(0, 18)!), '18s');
  assert.equal(formatSessionDuration(sessionHours(3, 45)!), '3m 45s');
  assert.equal(formatSessionDuration(sessionHours(125, 8)!), '2h 5m 8s');
  assert.equal(formatSessionDuration(1.5), '1h 30m');
  assert.equal(formatSessionDuration(0), '0m');
});

test('empty, negative, fractional and invalid duration fields cannot be saved', () => {
  for (const [minutes, seconds] of [[0, 0], [-1, 30], [0.5, 0], [1, 60], [5, -1], [NaN, 0], [Infinity, 0]]) {
    assert.equal(sessionHours(minutes, seconds), null);
  }
});
