import { getReleaseCountdown } from './release-date';
import type { Game, PurchaseQueueEntry } from './types';

export interface PurchaseActions {
  onAddGame: (game: Omit<Game, 'id' | 'userId' | 'createdAt' | 'updatedAt'>) => Promise<Game>;
  onUpdateGame: (id: string, updates: Partial<Game>) => Promise<Game>;
  markPurchased: (id: string, price: number, gameId: string) => Promise<void>;
}

function normalized(value: string) {
  return value.trim().replace(/\s+/g, ' ').toLowerCase();
}

export type PurchaseIdentity = Pick<PurchaseQueueEntry, 'gameName' | 'gameId' | 'rawgId' | 'platform'>;

export function samePurchase(a: PurchaseIdentity, b: PurchaseIdentity) {
  if (a.gameId && b.gameId) return a.gameId === b.gameId;
  if (a.platform && b.platform && normalized(a.platform) !== normalized(b.platform)) return false;
  if (a.rawgId && b.rawgId) return a.rawgId === b.rawgId;
  return normalized(a.gameName) === normalized(b.gameName);
}

// Keep reservations local to one mounted workspace. Failed writes release their
// reservation so an explicit retry can try again.
export function sharePendingWrites<Key, Result>(matches: (a: Key, b: Key) => boolean) {
  const pending = new Map<Key, Promise<Result>>();
  return (key: Key, save: () => Promise<Result>) => {
    for (const [other, task] of pending) {
      if (matches(key, other)) return task;
    }
    const task = save().finally(() => pending.delete(key));
    pending.set(key, task);
    return task;
  };
}

export function purchaseMatches(entry: PurchaseIdentity & { id?: string }, games: Game[]) {
  // The library write can survive a failed queue write, even across a reload or rename.
  if (entry.id) {
    const saved = games.filter(game => game.purchaseQueueEntryId === entry.id);
    if (saved.length > 1 && saved.some(game => game.id === entry.gameId)) {
      return saved.filter(game => game.id === entry.gameId);
    }
    if (saved.length) return saved;
  }
  if (entry.gameId) return games.filter(game => game.id === entry.gameId);

  const matches = games.filter(game => samePurchase(entry, {
    gameName: game.name, rawgId: game.rawgId, platform: game.platform,
  }));
  const exact = matches.filter(game => entry.rawgId && game.rawgId === entry.rawgId);
  return exact.length ? exact : matches;
}

export function findPurchaseGame(entry: PurchaseQueueEntry, games: Game[]) {
  const matches = purchaseMatches(entry, games);
  return matches.length === 1 ? matches[0] : undefined;
}

export function localPurchaseDate(now = new Date()) {
  return [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-');
}

export function resolveQueueReleases(stored: PurchaseQueueEntry[], games: Game[], now = new Date()) {
  const pendingLinks: PurchaseQueueEntry[] = [];
  const watchEntries: PurchaseQueueEntry[] = [];
  const entries = stored.map(entry => {
    if (entry.purchased) return entry;
    const game = findPurchaseGame(entry, games);
    if (game && game.status !== 'Wishlist') {
      pendingLinks.push(entry);
      return entry;
    }
    const resolved = game?.releaseDate && !entry.releaseDateOverride
      ? { ...entry, releaseDate: game.releaseDate } : entry;
    watchEntries.push(resolved);
    return resolved;
  });
  const upcomingEntries: PurchaseQueueEntry[] = [];
  let releasingSoon = 0;
  for (const entry of watchEntries) {
    const days = getReleaseCountdown(entry.releaseDate, now);
    if (!days) continue;
    if (entry.intent === 'committed') upcomingEntries.push(entry);
    if (days <= 90) releasingSoon++;
  }
  return { entries, pendingLinks, watchEntries, upcomingEntries, releasingSoon };
}

export async function completePurchase(
  entry: PurchaseQueueEntry,
  games: Game[],
  paid: number | undefined,
  { onAddGame, onUpdateGame, markPurchased }: PurchaseActions,
) {
  const matches = purchaseMatches(entry, games);
  if (matches.length > 1) throw new Error('Select the library game for this purchase.');
  let game = matches[0];
  if (entry.purchased) {
    if (!game) throw new Error('This purchase has already been recorded.');
    return game;
  }
  if (!game || game.status === 'Wishlist') {
    const price = paid ?? entry.currentPrice ?? entry.targetPrice ?? 0;
    if (!Number.isFinite(price) || price < 0) throw new Error('Enter a valid purchase price.');
    const details = {
      purchaseQueueEntryId: entry.id,
      price,
      datePurchased: localPurchaseDate(),
      status: 'Not Started' as const,
      acquiredFree: price === 0,
      ...(entry.platform && { platform: entry.platform }),
      ...(entry.genre && { genre: entry.genre }),
      ...(entry.thumbnail && { thumbnail: entry.thumbnail }),
      ...(entry.rawgId && { rawgId: entry.rawgId }),
      ...(entry.releaseDate && !game?.releaseDate && { releaseDate: entry.releaseDate }),
      ...(entry.metacriticScore != null && { metacriticScore: entry.metacriticScore }),
      ...(entry.rawgRating != null && { rawgRating: entry.rawgRating }),
      ...(entry.notes && !game?.notes && { notes: entry.notes }),
      ...(entry.msrpEstimate && !game?.originalPrice && entry.msrpEstimate > price && { originalPrice: entry.msrpEstimate }),
    };
    game = game
      ? await onUpdateGame(game.id, details)
      : await onAddGame({ ...details, name: entry.gameName, hours: 0, rating: 0, playLogs: [] });
  }
  // Never reset an owned game's progress or charge it again on a retry.
  await markPurchased(entry.id, game.price, game.id);
  return game;
}
