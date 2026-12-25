import assert from 'node:assert/strict';
import test from 'node:test';
import { decisionFor, planDraft, planUpdate, offerTiming, plusMatch, plusDeadline } from '../lib/buy-plan';
import type { GameRecommendation, PurchaseQueueEntry } from '../lib/types';

const game = { gameName: 'Asteroid', platform: 'PS5' } as PurchaseQueueEntry;
const rec = { gameName: 'Asteroid', subscriptionService: 'PS Plus', subscriptionBucket: 'monthly', catalogMonth: '2026-12' } as GameRecommendation;

test('percentage targets survive an unknown MSRP and become cent-rounded prices once known', () => {
  const plan = { ...planDraft(), decision: 'discount' as const, percent: '35' };
  assert.equal(planUpdate(plan)?.targetDiscountPercent, 35);
  assert.equal(planUpdate(plan)?.targetPrice, undefined);
  assert.equal(planUpdate(plan, 69.99)?.targetPrice, 45.49);
  assert.equal(planUpdate({ ...plan, percent: '100' }, 70)?.targetPrice, 0);
  assert.equal(planUpdate({ ...plan, percent: '101' }, 70), null);
});

test('purchase decisions preserve old records and synchronize budget intent', () => {
  assert.equal(decisionFor({ ...game, isMaybe: true }), 'potential');
  assert.equal(decisionFor({ ...game, targetPrice: 0 }), 'discount');
  assert.equal(planUpdate({ ...planDraft(), decision: 'potential' })?.intent, 'maybe');
  assert.equal(planUpdate({ ...planDraft(), decision: 'reconsider' })?.intent, 'deferred');
  assert.equal(planUpdate({ ...planDraft(), decision: 'deadline' }), null);
  assert.equal(planUpdate({ ...planDraft(), decision: 'deadline', buyBy: '2027-02-01' })?.intent, 'committed');
});

test('offer expiry takes precedence over play estimates', () => {
  assert.match(offerTiming('2026-12-11', undefined, '2026-12-12'), /ended/);
  assert.match(offerTiming('2026-12-11', '2026-12-12', '2026-12-10'), /before/);
  assert.match(offerTiming('2026-12-11', '2026-12-11', '2026-12-10'), /covers/);
});

test('current monthly PS Plus games have a conservative claim deadline and expire on rollover', () => {
  const now = new Date(2027, 0, 4);
  assert.equal(plusMatch(game, [rec], now), rec);
  assert.equal(plusDeadline(rec, now), '2027-01-04');
  assert.equal(plusMatch(game, [rec], new Date(2027, 0, 5)), undefined);
  assert.equal(plusMatch({ ...game, platform: 'PC' }, [rec], now), undefined);
  assert.equal(plusDeadline({ ...rec, subscriptionBucket: 'catalog' }, now), undefined);
});

import { buildBuyQueueAIContext, getPriceWatchAlerts, getSaleSeasonIndicator } from '../lib/calculations';

test('Buy Queue distinguishes recurring estimates from user-saved windows', () => {
  const now = new Date(2026,11,22);
  assert.match(getSaleSeasonIndicator([],now)!.label, /^Estimated/);
  const sale = getSaleSeasonIndicator([{name:'Winter sale',start:'2026-12-25',end:'2027-01-02'}],now);
  assert.equal(sale?.daysUntil,3);
  assert.match(sale!.label,/^Saved/);
});

test('expired offers cannot trigger sale alerts or appear as current AI prices', () => {
  const expired = {...game, currentPrice: 15, targetPrice: 20, offerEndsOn: '2020-03-31'};
  assert.deepEqual(getPriceWatchAlerts([expired]), []);
  assert.equal(buildBuyQueueAIContext([expired],[],[],[],null,0).entries[0].currentPrice,null);
});
