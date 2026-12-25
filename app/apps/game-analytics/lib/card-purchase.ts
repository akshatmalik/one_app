import { format, isValid, parseISO } from 'date-fns';
import { decisionFor, decisionLabels, plusDeadline, plusMatch } from './buy-plan';
import { findPurchaseGame, samePurchase } from './purchase';
import type { Game, GameRecommendation, PurchaseQueueEntry } from './types';

export interface CardPurchaseProps {
  game: Game;
  games: Game[];
  entries: PurchaseQueueEntry[];
  subscriptions: GameRecommendation[];
  today: string;
  hidePrices?: boolean;
}

export function cardOffer(entry: PurchaseQueueEntry, today: string) {
  const expired = !!entry.offerEndsOn && entry.offerEndsOn < today;
  const current = expired ? undefined : entry.currentPrice;
  const target = entry.targetPrice ?? (entry.targetDiscountPercent != null && entry.msrpEstimate
    ? Math.round(entry.msrpEstimate * (100 - entry.targetDiscountPercent)) / 100 : undefined);
  return { expired, current, target, met: current != null && target != null && current <= target };
}

const money = (price: number) => '$' + price.toFixed(2).replace(/\.00$/, '');
const day = (value: string, today: string) => {
  const date = parseISO(value);
  if (!isValid(date)) return 'TBA';
  return format(date, value.slice(0, 4) === today.slice(0, 4) ? 'MMM d' : 'MMM d, yyyy');
};

export function cardPurchaseEntry(game: Game, games: Game[], entries: PurchaseQueueEntry[]) {
  const identity = { gameId: game.id, gameName: game.name, platform: game.platform, rawgId: game.rawgId };
  // A title-only match must identify one library edition and one pending purchase.
  const matches = entries.filter(entry => !entry.purchased && entry.userId === game.userId &&
    (entry.id === game.purchaseQueueEntryId || samePurchase(entry, identity)) &&
    findPurchaseGame(entry, games)?.id === game.id);
  return matches.length === 1 ? matches[0] : undefined;
}

export function purchaseInsight({ game, games, entries, subscriptions, today, hidePrices }: CardPurchaseProps) {
  if (game.status !== 'Wishlist') return null;
  const identity = { gameId: game.id, gameName: game.name, platform: game.platform, rawgId: game.rawgId };
  const now = parseISO(today);
  const plus = plusMatch(identity, subscriptions.filter(rec => rec.userId === game.userId), now);
  if (plus) {
    const deadline = plusDeadline(plus, now);
    return {
      title: 'Check PS Plus' + (plus.subscriptionTier ? ' ' + plus.subscriptionTier : ''),
      detail: deadline ? 'Claim by ' + day(deadline, today) + ' (est.)' : 'Verify catalog access',
      tone: 'plus',
    };
  }

  const entry = cardPurchaseEntry(game, games, entries);
  if (!entry) return null;
  const { expired, current, target, met } = cardOffer(entry, today);
  const goal = target != null ? money(target) : entry.targetDiscountPercent != null ? entry.targetDiscountPercent + '% off' : '';
  const prices = hidePrices ? '' : [
    current != null ? money(current) : '',
    goal ? 'Target ' + goal : '',
  ].filter(Boolean).join(' · ');
  const decision = decisionFor(entry);
  const title = expired ? 'Offer expired' : met ? 'Target reached'
    : decision === 'discount' ? 'Wait for discount' : decision === 'now' ? 'Planned buy' : decisionLabels[decision];
  const timing = expired ? 'Refresh price' : entry.offerEndsOn ? 'Ends ' + day(entry.offerEndsOn, today)
    : entry.buyByDate ? (entry.buyByDate < today ? 'Review deadline' : 'Buy by ' + day(entry.buyByDate, today)) : '';
  return {
    title: [title, timing].filter(Boolean).join(' · '),
    detail: prices,
    tone: expired ? 'expired' : met ? 'deal' : 'watch',
  };
}
