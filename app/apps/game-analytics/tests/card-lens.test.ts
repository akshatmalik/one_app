import test from 'node:test';
import assert from 'node:assert/strict';
import { lensMetric, resolveLens } from '../lib/card-lens';
import type { GameWithMetrics } from '../hooks/useAnalytics';

test('auto lens follows sorting but never overrides a chosen lens', () => {
  assert.equal(resolveLens('Auto', 'costPerHour'), 'Value');
  assert.equal(resolveLens('Auto', 'hours'), 'Play');
  assert.equal(resolveLens('Auto', 'rating'), 'Rank');
  assert.equal(resolveLens('Memories', 'rating'), 'Memories');
});
test('value distinguishes purchases, unplayed games and free access', () => {
  const metric = (extra: Partial<GameWithMetrics>) => lensMetric('Value', {price:24,totalHours:4, ...extra} as GameWithMetrics, '2026-03-20', null);
  assert.equal(metric({})?.value, '$6');
  assert.equal(metric({totalHours:0})?.label, 'paid');
  assert.equal(metric({acquiredFree:true})?.value, 'Free');
  assert.equal(metric({status:'Wishlist'})?.label, 'list price');
});
