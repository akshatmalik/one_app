'use client';

import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { Game, PurchaseQueueEntry, PurchaseIntent } from '../lib/types';
import { localPurchaseDate, purchaseMatches, resolveQueueReleases, samePurchase, sharePendingWrites, type PurchaseIdentity } from '../lib/purchase';
import { createPurchaseQueueRepository } from '../lib/purchase-queue-storage';

function sortEntries(data: PurchaseQueueEntry[]): PurchaseQueueEntry[] {
  return [...data].sort((a, b) => {
    if (a.priority !== b.priority) return a.priority - b.priority;
    return new Date(a.addedAt).getTime() - new Date(b.addedAt).getTime();
  });
}

// Migrate legacy `isMaybe` flag into the `intent` field so the rest of the app
// only has to reason about one source of truth.
function normalizeIntent(e: PurchaseQueueEntry): PurchaseQueueEntry {
  if (e.intent) return e;
  return { ...e, intent: e.isMaybe ? 'maybe' : 'committed' };
}

const priceOf = (e: PurchaseQueueEntry): number =>
  e.targetPrice ?? e.currentPrice ?? e.msrpEstimate ?? 0;

export function usePurchaseQueue(userId: string | null, games: Game[] = []) {
  const purchaseQueueRepository = useMemo(() => createPurchaseQueueRepository(userId), [userId]);
  const [storedEntries, renderEntries] = useState<PurchaseQueueEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const requestId = useRef(0);

  // Sequential saves can finish before React commits the previous render.
  const entriesRef = useRef<PurchaseQueueEntry[]>([]);
  const setEntries = useCallback((next: React.SetStateAction<PurchaseQueueEntry[]>) => {
    entriesRef.current = typeof next === 'function' ? next(entriesRef.current) : next;
    renderEntries(entriesRef.current);
  }, []);
  const [createOnce] = useState(() => sharePendingWrites<PurchaseIdentity, PurchaseQueueEntry>(samePurchase));
  const [purchaseOnce] = useState(() => sharePendingWrites<string, Game>((a, b) => a === b));

  // `showLoading` only on the initial load so background re-syncs never blank the tab.
  const refresh = useCallback(async (showLoading = false) => {
    const request = ++requestId.current;
    try {
      if (showLoading) setLoading(true);
      const data = await purchaseQueueRepository.getAll();
      if (request !== requestId.current) return;
      setLoadFailed(false);
      setEntries(sortEntries(data.map(normalizeIntent)));
    } catch (e) {
      if (request !== requestId.current) return;
      setLoadFailed(true);
      console.error('Failed to load purchase queue', e);
    } finally {
      if (request === requestId.current) setLoading(false);
    }
  }, [purchaseQueueRepository, setEntries]);

  useEffect(() => {
    setEntries([]);
    refresh(true);
  }, [userId, refresh, setEntries]);

  const addEntry = useCallback(async (
    data: Omit<PurchaseQueueEntry, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
  ): Promise<PurchaseQueueEntry> => createOnce(data, async () => {
    const existing = entriesRef.current.find(e => !e.purchased && samePurchase(e, data));
    if (existing) return existing;
    const matches = purchaseMatches(data, games);
    const wishlist = matches.length === 1 && matches[0].status === 'Wishlist' ? matches[0] : undefined;
    const entry = await purchaseQueueRepository.create(wishlist ? {
      ...data,
      gameId: wishlist.id,
      releaseDateOverride: !!data.releaseDate && data.releaseDate !== wishlist.releaseDate,
    } : data);
    setEntries(prev => sortEntries([...prev, normalizeIntent(entry)]));
    return entry;
  }), [createOnce, games, purchaseQueueRepository, setEntries]);

  // Optimistic: apply locally first, persist in the background, roll back on failure.
  const updateEntry = useCallback(async (
    id: string,
    updates: Partial<PurchaseQueueEntry>
  ): Promise<void> => {
    const snapshot = entriesRef.current;
    const now = new Date().toISOString();
    setEntries(prev => sortEntries(prev.map(e => e.id === id ? { ...e, ...updates, updatedAt: now } : e)));
    try {
      await purchaseQueueRepository.update(id, updates);
    } catch (e) {
      console.error('Failed to update purchase queue entry', e);
      setEntries(snapshot);
      throw e;
    }
  }, [purchaseQueueRepository, setEntries]);

  const deleteEntry = useCallback(async (id: string): Promise<void> => {
    const snapshot = entriesRef.current;
    setEntries(prev => prev.filter(e => e.id !== id));
    try {
      await purchaseQueueRepository.delete(id);
    } catch (e) {
      console.error('Failed to delete purchase queue entry', e);
      setEntries(snapshot);
      throw e;
    }
  }, [purchaseQueueRepository, setEntries]);

  // Keep the library link visible until the queue write succeeds.
  const markPurchased = useCallback(async (id: string, purchasePrice: number, gameId: string) => {
    const updates = { purchased: true, purchasedAt: new Date().toISOString(), purchasePrice, gameId };
    const saved = await purchaseQueueRepository.update(id, updates);
    setEntries(prev => prev.map(e => e.id === id ? { ...e, ...updates, updatedAt: saved.updatedAt } : e));
  }, [purchaseQueueRepository, setEntries]);

  const setIntent = useCallback(async (id: string, intent: PurchaseIntent): Promise<void> => {
    // Keep the legacy flag in sync for any older client/data path.
    await updateEntry(id, { intent, isMaybe: intent === 'maybe' });
  }, [updateEntry]);

  // Reassign `priority` to match a new manual order. Optimistic with rollback.
  const reorderEntries = useCallback(async (orderedIds: string[]): Promise<void> => {
    const snapshot = entriesRef.current;
    const idToPriority = new Map(orderedIds.map((id, i) => [id, i + 1]));
    setEntries(prev => sortEntries(prev.map(e =>
      idToPriority.has(e.id) ? { ...e, priority: idToPriority.get(e.id)! } : e
    )));
    try {
      await Promise.all(orderedIds.map((id, i) => purchaseQueueRepository.update(id, { priority: i + 1 })));
    } catch (e) {
      console.error('Failed to reorder purchase queue', e);
      setEntries(snapshot);
      throw e;
    }
  }, [purchaseQueueRepository, setEntries]);

  // ── Derived buckets ──────────────────────────────────────────────
  const today = localPurchaseDate();
  const { entries, watchEntries, pendingLinks, upcomingEntries, releasingSoon } = useMemo(
    () => resolveQueueReleases(storedEntries, games, new Date(today + 'T00:00:00')),
    [storedEntries, games, today],
  );
  const activeEntries = watchEntries.filter(e => e.intent === 'committed');
  const maybeEntries = watchEntries.filter(e => e.intent === 'maybe');
  const deferredEntries = watchEntries.filter(e => e.intent === 'deferred');
  const purchasedEntries = entries.filter(e => e.purchased);

  const availableEntries = activeEntries.filter(e => !upcomingEntries.includes(e));

  // Budget plan counts committed games only — maybe & deferred are excluded.
  const plannedSpend = activeEntries.reduce((sum, e) => sum + priceOf(e), 0);
  const maybeSpend = maybeEntries.reduce((sum, e) => sum + priceOf(e), 0);
  const deferredSpend = deferredEntries.reduce((sum, e) => sum + priceOf(e), 0);

  // Full-price (MSRP) total for committed games — the "buy now, no waiting" scenario.
  const fullPriceSpend = activeEntries.reduce(
    (sum, e) => sum + (e.msrpEstimate ?? e.currentPrice ?? e.targetPrice ?? 70),
    0
  );

  return {
    entries,
    watchEntries,
    pendingLinks,
    purchaseOnce,
    activeEntries,
    maybeEntries,
    deferredEntries,
    upcomingEntries,
    availableEntries,
    purchasedEntries,
    loading,
    loadFailed,
    plannedSpend,
    fullPriceSpend,
    maybeSpend,
    deferredSpend,
    releasingSoon,
    addEntry,
    updateEntry,
    deleteEntry,
    markPurchased,
    setIntent,
    reorderEntries,
    refresh,
  };
}
