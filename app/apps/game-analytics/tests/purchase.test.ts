import assert from 'node:assert/strict';
import test from 'node:test';
import { completePurchase, findPurchaseGame, localPurchaseDate, resolveQueueReleases, samePurchase, sharePendingWrites, type PurchaseActions } from '../lib/purchase';
import type { Game, PurchaseQueueEntry } from '../lib/types';

const timestamps = { userId: 'u', createdAt: '2026-02-10', updatedAt: '2026-02-10' };
const entry: PurchaseQueueEntry = {
  ...timestamps, id: 'queue', gameName: 'New Title', platform: 'PC', rawgId: 42,
  metacriticScore: 85, releaseDate: '2026-01-10', rawgRating: 4.5, notes: 'Sale',
  currentPrice: 30, msrpEstimate: 60, purchased: false, isDayOneBuy: false,
  priority: 1, addedAt: timestamps.createdAt,
};
const wishlist: Game = {
  ...timestamps, id: 'wish', name: 'Old Title', price: 0, notes: 'Keep me',
  hours: 0, rating: 0, status: 'Wishlist',
};

function library(games: Game[]) {
  const calls: unknown[] = [];
  const actions: PurchaseActions = {
    async onAddGame(data) {
      const game = { ...timestamps, ...data, id: 'new' };
      games.push(game);
      calls.push('create');
      return game;
    },
    async onUpdateGame(id, updates) {
      const game = games.find(g => g.id === id)!;
      calls.push(['update', id]);
      return Object.assign(game, updates);
    },
    async markPurchased(...args) { calls.push(args); },
  };
  return { actions, games, calls };
}

test('promotes the linked wishlist record first, preserving notes and adding release data', async () => {
  const { actions, games, calls } = library([{ ...wishlist }, { ...wishlist, id: 'other', name: entry.gameName }]);
  const game = await completePurchase({ ...entry, gameId: wishlist.id }, games, 20, actions);
  assert.deepEqual(calls, [['update', 'wish'], ['queue', 20, 'wish']]);
  assert.equal(game.status, 'Not Started');
  assert.equal(game.notes, wishlist.notes);
  assert.equal(game.originalPrice, 60);
  assert.equal(game.rawgId, 42);
  assert.equal(game.releaseDate, entry.releaseDate);
  assert.equal(game.metacriticScore, entry.metacriticScore);
  assert.equal(game.rawgRating, entry.rawgRating);
});

test('a failed library save leaves the queue untouched', async () => {
  const { actions, games, calls } = library([]);
  await assert.rejects(completePurchase(entry, games, 10, {
    ...actions, async onAddGame() { throw new Error('library offline'); },
  }), /library offline/);
  assert.deepEqual(calls, []);
});

test('retry after queue failure reuses the saved library game, even after a rename', async () => {
  const { actions, games, calls } = library([]);
  await assert.rejects(completePurchase(entry, games, 0, {
    ...actions, async markPurchased() { throw new Error('queue offline'); },
  }), /queue offline/);
  const saved = { ...games[0], name: 'Renamed', rawgId: undefined, hours: 3 };
  const game = await completePurchase(entry, [saved], undefined, actions);
  assert.deepEqual(calls, ['create', ['queue', 0, 'new']]);
  assert.equal(game.hours, 3);
  assert.equal(game.acquiredFree, true);
  assert.equal(game.notes, entry.notes);
});

test('legacy entries can match by RAWG or normalized title without merging conflicting games', () => {
  const titled = { ...wishlist, name: ' NEW   title ' };
  assert.equal(findPurchaseGame(entry, [titled]), titled);
  assert.equal(findPurchaseGame(entry, [{ ...wishlist, rawgId: 42 }])?.id, wishlist.id);
  assert.equal(findPurchaseGame(entry, [{ ...titled, rawgId: 43 }]), undefined);
  assert.equal(findPurchaseGame(entry, [{ ...titled, platform: 'PS5' }]), undefined);
});

test('queue duplicate checks prioritize linked wishlist IDs and distinguish platforms', () => {
  const linked = { ...entry, gameId: 'wish' };
  assert.ok(samePurchase(linked, { gameId: 'wish', gameName: 'Renamed' }));
  assert.ok(samePurchase(entry, { gameName: 'Other title', rawgId: 42 }));
  assert.ok(samePurchase(entry, { gameName: 'new  TITLE' }));
  assert.ok(!samePurchase(linked, { ...linked, gameId: 'another' }));
  assert.ok(!samePurchase(entry, { ...entry, platform: 'PS5' }));
});

test('ambiguous legacy titles require a choice and never create an extra game', async () => {
  const { games, actions, calls } = library(['a', 'b'].map(id => ({ ...wishlist, id, name: entry.gameName })));
  assert.equal(findPurchaseGame(entry, games), undefined);
  await assert.rejects(completePurchase(entry, games, 30, actions), /Select/);
  assert.deepEqual(calls, []);
  await completePurchase({ ...entry, gameId: 'b' }, games, 30, actions);
  assert.deepEqual(calls, [['update', 'b'], ['queue', 30, 'b']]);
});

test('release changes follow the linked wishlist game on local dates unless manually overridden', () => {
  const now = new Date(2026, 0, 10, 23, 55);
  const linked = { ...entry, gameId: wishlist.id, intent: 'committed' as const };
  const changed = { ...wishlist, releaseDate: '2026-01-11' };
  assert.equal(localPurchaseDate(now), '2026-01-10');
  const queue = resolveQueueReleases([linked], [changed], now);
  assert.equal(queue.upcomingEntries[0].releaseDate, changed.releaseDate);
  assert.equal(queue.releasingSoon, 1);
  assert.equal(linked.releaseDate, '2026-01-10');
  assert.equal(resolveQueueReleases([linked], [changed], new Date(2026, 0, 11)).upcomingEntries.length, 0);
  const manual = resolveQueueReleases([{ ...linked, releaseDateOverride: true }], [changed], now);
  assert.equal(manual.entries[0].releaseDate, linked.releaseDate);
  assert.equal(manual.upcomingEntries.length, 0);
});

test('completed or partially saved purchases stay out of upcoming releases after reloading', async () => {
  const owned = { ...wishlist, status: 'In Progress' as const, purchaseQueueEntryId: entry.id };
  const linked = { ...entry, intent: 'committed' as const };
  const now = new Date(2026, 0, 1);
  const { games, actions, calls } = library([owned]);
  assert.equal(resolveQueueReleases([linked], games, now).upcomingEntries.length, 0);
  const purchased = { ...linked, purchased: true };
  assert.equal(resolveQueueReleases([purchased], [], now).releasingSoon, 0);
  await completePurchase(purchased, games, 25, actions);
  assert.deepEqual(calls, []);
});

test('a pending library link stays available for retry without inflating planned spending', () => {
  const owned = { ...wishlist, status: 'In Progress' as const, purchaseQueueEntryId: entry.id };
  const planned = { ...entry, id: 'other', gameName: 'Other', rawgId: 123, currentPrice: 15 };
  const bought = { ...entry, id: 'bought', purchased: true };
  const queue = resolveQueueReleases([entry, planned, bought], [owned]);
  assert.deepEqual(queue.pendingLinks, [entry]);
  assert.deepEqual(queue.watchEntries, [planned]);
  assert.equal(queue.watchEntries.reduce((sum, e) => sum + (e.currentPrice ?? 0), 0), 15);
});

test('rapid duplicate saves share one operation and failed writes can be retried', async () => {
  const save = sharePendingWrites<PurchaseQueueEntry, number>(samePurchase);
  let attempts = 0;
  const write = async () => {
    if (++attempts === 1) throw new Error('offline');
    return attempts;
  };
  const first = save(entry, write);
  assert.equal(save({ ...entry, gameName: 'Renamed' }, write), first);
  await assert.rejects(first, /offline/);
  const retry = save(entry, write);
  assert.equal(save(entry, write), retry);
  assert.equal(await retry, 2);
  assert.equal(attempts, 2);
});

test('simultaneous confirmations add one library record and perform one queue update', async () => {
  const { games, actions, calls } = library([]);
  const save = sharePendingWrites<string, Game>((a, b) => a === b);
  const confirm = () => save(entry.id, () => completePurchase(entry, [...games], 20, actions));
  await Promise.all([confirm(), confirm()]);
  assert.deepEqual(calls, ['create', ['queue', 20, 'new']]);
});
