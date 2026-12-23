import assert from 'node:assert/strict';
import { test } from 'node:test';
import { saleCalendar } from '../lib/sale-calendar';
import type { PurchaseQueueEntry } from '../lib/types';

const entry = (id: string, extra: Partial<PurchaseQueueEntry> = {}): PurchaseQueueEntry => ({
  id, userId: 'local', gameName: id, isDayOneBuy: false, purchased: false, priority: 1,
  currentPrice: 30, targetPrice: 20, addedAt: '', createdAt: '', updatedAt: '', ...extra,
});
const options = {
  today: '2026-01-01', weeklyHours: 7, ownedHours: 2, typical: 10, games: [], budget: null, includeOptional: false,
  windows: [1, 8, 15, 22, 29].map(d => ({
    start: '2026-01-' + String(d).padStart(2, '0'), end: '2026-01-' + String(d + 2).padStart(2, '0'),
    estimated: true, name: 'Sale ' + d,
  })),
  entries: [entry('A'), entry('B'), entry('C')],
};

test('four sale periods carry unused hours into the next and wait when covered', () => {
  const result = saleCalendar(options);
  assert.deepEqual(result.rows.map(r => r.picks.map(p => p.name)), [['A'], ['B'], [], ['C']]);
  assert.deepEqual(result.rows.map(r => r.carry), [5, 8, 1, 4]);
  assert.equal(result.total, 60);
});

test('spending cap is shared, optional buys opt-in, duplicates excluded', () => {
  const entries = [entry('A'), entry('copy', { gameName: 'A' }), entry('B', { intent: 'maybe' }), entry('C', { intent: 'deferred' })];
  assert.equal(saleCalendar({ ...options, entries }).count, 1);
  assert.equal(saleCalendar({ ...options, entries, includeOptional: true }).count, 2);
  assert.equal(saleCalendar({ ...options, budget: 39 }).total, 20);
});

test('mid-sale launch cannot cover earlier hours and later launches wait', () => {
  const entries = [entry('A', { releaseDate: '2026-01-03' }), entry('B', { releaseDate: '2026-01-05' })];
  const { rows } = saleCalendar({ ...options, entries, ownedHours: 0 });
  assert.equal(rows[0].gap, 2);
  assert.equal(rows[0].picks[0].date, '2026-01-03');
  assert.equal(rows[1].picks[0].name, 'B');
});

test('exclude expired deadlines, unknown prices, TBA dates and owned matches', () => {
  const entries = [entry('A', { buyByDate: '2025-12-31' }), entry('B', { currentPrice: undefined, targetPrice: undefined, releaseDate: '2025-12-31' }),
    entry('C', { currentPrice: undefined }), entry('D')];
  const games = [{ id: 'd', name: 'D', userId: '', createdAt: '', updatedAt: '', price: 10, hours: 1, rating: 0, status: 'Not Started' as const }];
  assert.equal(saleCalendar({ ...options, entries, games }).count, 0);
});

test('a gap before the first window is separate from future demand', () => {
  const result = saleCalendar({ ...options, today: '2025-12-25' });
  assert.equal(result.preSaleGap, 5);
  assert.equal(result.rows[0].gap, 0);
});

test('saved month and year caps include previous spending across every sale', () => {
  assert.equal(saleCalendar({...options,limits:{'2026-01':30}}).count,1);
  assert.equal(saleCalendar({...options,limits:{'2026-01':70,'2026':40}}).count,2);
  assert.equal(saleCalendar({...options,limits:{'2026-01':30},games:[
    {id:'paid',name:'Paid',datePurchased:'2026-01-01',price:15,status:'Completed',userId:'local',hours:1,rating:0,updatedAt:'',createdAt:''},
  ]}).count,0);
});

test('an expired offer falls back to the target without inventing savings', () => {
  const entries = [entry('A', { currentPrice: 12, offerEndsOn: '2025-12-31' })];
  const pick = saleCalendar({ ...options, entries }).rows[0].picks[0];
  assert.equal(pick.price, 20);
  assert.equal(pick.priceSource, 'target');
  assert.equal(pick.savings, null);
});

test('a cheaper recorded offer counts through its last day and saves against retail', () => {
  const entries = [entry('A', { currentPrice: 12, offerEndsOn: options.today, msrpEstimate: 50 })];
  const pick = saleCalendar({ ...options, entries }).rows[0].picks[0];
  assert.equal(pick.price, 12);
  assert.equal(pick.priceSource, 'recorded');
  assert.equal(pick.savings, 38);
});

test('missing a target can reduce coverage under the same spending limit', () => {
  const inputs = { ...options, budget: 40 };
  const baseline = saleCalendar(inputs);
  const stress = saleCalendar({ ...inputs, ignoreTargets: true });
  assert.equal(baseline.total, 40);
  assert.equal(baseline.uncoveredHours, 6);
  assert.equal(stress.total, 30);
  assert.equal(stress.count, 1);
  assert.equal(stress.uncoveredHours, 16);
  assert.equal(inputs.entries[0].targetPrice, 20);
});

test('without targets expired offers use retail or skip a game with no usable price', () => {
  const expired = { offerEndsOn: '2025-12-31', targetDiscountPercent: 50 };
  const entries = [entry('A', expired), entry('B', { ...expired, msrpEstimate: 60, targetPrice: undefined })];
  const plan = saleCalendar({ ...options, entries, ignoreTargets: true });
  assert.equal(plan.count, 1);
  assert.equal(plan.rows[0].picks[0].priceSource, 'retail');
  assert.equal(plan.total, 60);
  assert.equal(plan.savings, 0);
});

test('deferred hours avoid unnecessary buys and carry once across sale boundaries', () => {
  const unlocks = [{date: '2026-01-03', hours: 5}, {date: '2026-01-08', hours: 7}];
  const result = saleCalendar({ ...options, unlocks });
  assert.deepEqual(result.rows.map(row => row.opening), [2, 7, 0, 3]);
  assert.deepEqual(result.rows.map(row => row.picks.length), [0, 0, 1, 1]);
  const early = saleCalendar({ ...options, windows: options.windows.slice(1), unlocks: [{date:'2026-01-06',hours:10}] });
  assert.equal(early.preSaleGap, 3);
  assert.equal(early.rows[0].opening, 8);
});
