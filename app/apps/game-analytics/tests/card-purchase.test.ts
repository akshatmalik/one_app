import assert from 'node:assert/strict';
import test from 'node:test';
import { purchaseInsight } from '../lib/card-purchase';
import type { Game, GameRecommendation, PurchaseQueueEntry } from '../lib/types';

const base = { userId: 'local', createdAt: '', updatedAt: '' };
const game: Game = { ...base, id:'g', name:'Orbit', status:'Wishlist', platform:'PS5', price:0, rating:0, hours:0 };
const entry: PurchaseQueueEntry = {
  ...base, id:'e', gameName:'Orbit', isDayOneBuy:false, purchased:false, addedAt:'', priority:1,
  currentPrice:20, targetDiscountPercent:50, msrpEstimate:50, offerEndsOn:'2027-01-04',
};
const options = { game, games:[game], entries:[entry], subscriptions:[], today:'2027-01-04' };

test('wishlist cards match derived targets through expiry and suppress stale or hidden prices', () => {
  assert.deepEqual(purchaseInsight(options), {
    title:'Target reached · Ends Jan 4', detail:'$20 · Target $25', tone:'deal',
  });
  assert.equal(purchaseInsight({ ...options, hidePrices:true })?.detail, '');
  const expired = purchaseInsight({ ...options, today:'2027-01-05' });
  assert.equal(expired?.tone, 'expired');
  assert.equal(expired?.detail, 'Target $25');
});

test('wishlist cards skip ambiguous editions, purchased entries and other accounts', () => {
  assert.equal(purchaseInsight({ ...options, games:[game, { ...game, id:'other' }] }), null);
  assert.equal(purchaseInsight({ ...options, entries:[{ ...entry, purchased:true }] }), null);
  assert.equal(purchaseInsight({ ...options, entries:[{ ...entry, userId:'other' }] }), null);
});

test('current PS Plus monthly match takes precedence only through the estimated claim window', () => {
  const rec: GameRecommendation = {
    ...base, id:'p', gameName:'Orbit', subscriptionService:'PS Plus', subscriptionBucket:'monthly',
    catalogMonth:'2026-12', status:'suggested', aiReason:'', suggestedAt:'',
  };
  const input = { ...options, subscriptions:[rec] };
  assert.equal(purchaseInsight(input)?.detail, 'Claim by Jan 4 (est.)');
  assert.equal(purchaseInsight({ ...input, today:'2027-01-05' })?.tone, 'expired');
  assert.equal(purchaseInsight({ ...input, subscriptions:[{ ...rec, userId:'other' }] })?.tone, 'deal');
});
