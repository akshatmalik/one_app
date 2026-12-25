import { coverage, type Unlock } from './play-coverage';
import { differenceInCalendarDays, parseISO, format } from 'date-fns';
import type { SaleWindow } from './sale-windows';
import { purchaseMatches, samePurchase } from './purchase';
import type { PurchaseQueueEntry, Game } from './types';

type Window = SaleWindow & { estimated: boolean };
interface CalendarInputs {
  today: string;
  windows: Window[];
  weeklyHours: number;
  ownedHours: number;
  unlocks?: Unlock[];
  typical: number;
  budget: number | null;
  limits?: Record<string, number>;
  includeOptional: boolean;
  ignoreTargets?: boolean;
  entries: PurchaseQueueEntry[];
  games: Game[];
}

type ProjectedPrice = {
  price: number;
  priceSource: 'recorded' | 'target' | 'retail';
  savings: number | null;
};

function projectedPrice(entry: PurchaseQueueEntry, date: string, ignoreTargets: boolean): ProjectedPrice | undefined {
  const current = entry.offerEndsOn && entry.offerEndsOn < date ? undefined : entry.currentPrice;
  const target = ignoreTargets ? undefined : entry.targetPrice ?? (entry.targetDiscountPercent && entry.msrpEstimate
    ? Math.round(entry.msrpEstimate * (100 - entry.targetDiscountPercent)) / 100 : undefined);
  if (!ignoreTargets && target == null && entry.targetDiscountPercent) return undefined;
  const retail = entry.msrpEstimate;
  const recorded = current != null && (target == null || current <= target);
  const price = recorded ? current : target ?? retail;
  if (price == null || !Number.isFinite(price) || price < 0) return undefined;
  return {
    price,
    priceSource: recorded ? 'recorded' : target != null ? 'target' : 'retail',
    savings: retail != null && Number.isFinite(retail) && retail > 0 ? Math.max(0, retail - price) : null,
  };
}

export function saleCalendar({ today, windows, weeklyHours, ownedHours, unlocks = [], typical, budget, limits = {}, includeOptional, ignoreTargets = false, entries, games }: CalendarInputs) {
  const upcoming = windows.filter(w => w.end >= today).sort((a, b) => a.start.localeCompare(b.start));
  const events = upcoming.filter((w, i) => !i || (w.start > today && w.start !== upcoming[i - 1].start)).slice(0, 5);
  const hoursBetween = (from: string, to: string) =>
    differenceInCalendarDays(parseISO(to), parseISO(from)) * weeklyHours / 7;
  const first = events[0]?.start;
  const before = coverage(today, first && first > today ? first : today, ownedHours, weeklyHours, unlocks);
  let carry = before.carry;
  const purchased: PurchaseQueueEntry[] = [];
  const candidates = entries.flatMap(entry => {
    const optional = entry.intent === 'maybe' || !!entry.isMaybe || entry.purchaseDecision === 'potential';
    if (entry.purchased || entry.intent === 'deferred' || entry.purchaseDecision === 'reconsider' ||
        (optional && !includeOptional)) return [];
    const matches = purchaseMatches(entry, games);
    const match = matches[0];
    if (matches.length > 1 || (match && match.status !== 'Wishlist')) return [];
    const release = (entry.releaseDate ?? match?.releaseDate)?.slice(0, 10);
    if (!release && (match?.releaseDateStatus === 'tba' || match?.releaseDateStatus === 'delayed' ||
        (entry.currentPrice == null && match?.releaseDateStatus !== 'released'))) return [];
    return [{ entry, optional, release, hours: match?.expectedHours || typical }];
  }).sort((a, b) => Number(a.optional) - Number(b.optional) ||
    (a.entry.buyByDate || '9999').localeCompare(b.entry.buyByDate || '9999') || a.entry.priority - b.entry.priority);

  // Year and month limits apply across sales, including overlapping windows.
  const spent: Record<string, number> = {};
  for (const game of games) {
    if (!game.datePurchased || game.status === 'Wishlist' || game.acquiredFree) continue;
    for (const key of [game.datePurchased.slice(0,4),game.datePurchased.slice(0,7)]) {
      spent[key] = (spent[key] ?? 0) + game.price;
    }
  }
  let total = 0;
  const rows = events.slice(0, -1).map((sale, index) => {
    const next = events[index + 1];
    const start = sale.start < today ? today : sale.start;
    const required = hoursBetween(start, next.start);
    const opening = carry;
    const picks: (ProjectedPrice & { name: string; optional: boolean; hours: number; date: string })[] = [];
    // Only buy on days when the title is out. Never fill a past gap retroactively.
    let cursor = start;
    let gap = 0;
    let spend = 0;
    const consume = (until: string) => {
      const period = coverage(cursor, until, carry, weeklyHours, unlocks);
      gap += period.gap;
      carry = period.carry;
      cursor = until;
    };
    const dates = new Set([start]);
    // A new monthly allowance can become available during the same sale.
    const boundary = parseISO(start);
    boundary.setMonth(boundary.getMonth()+1,1);
    const newMonth = format(boundary,'yyyy-MM-dd');
    if (newMonth <= sale.end && newMonth < next.start) dates.add(newMonth);
    for (const { release } of candidates) {
      if (release && release > start && release <= sale.end && release < next.start) dates.add(release);
    }
    for (const date of [...dates].sort()) {
      consume(date);
      for (const { entry, release, optional, hours } of candidates) {
        if (!coverage(date, next.start, carry, weeklyHours, unlocks).gap) break;
        if ((release && release > date) || (entry.buyByDate && entry.buyByDate < date) ||
            purchased.some(p => p.id === entry.id || samePurchase(p, entry))) continue;
        const projection = projectedPrice(entry, date, ignoreTargets);
        if (!projection) continue;
        const cost = projection.price;
        if (budget != null && total + cost > budget + 1e-6) continue;
        const periods = [date.slice(0,4),date.slice(0,7)];
        if (periods.some(key => limits[key] != null && (spent[key] ?? 0) + cost > limits[key] + 1e-6)) continue;
        for (const key of periods) spent[key] = (spent[key] ?? 0) + cost;
        picks.push({ name: entry.gameName, optional, ...projection, hours, date });
        purchased.push(entry);
        spend += cost;
        total += cost;
        carry += hours;
      }
    }
    consume(next.start);
    return { sale, next, required, opening, picks, spend, gap: gap < 1e-6 ? 0 : gap, carry };
  });
  const savings = rows.flatMap(row => row.picks).reduce((sum, pick) => sum + (pick.savings ?? 0), 0);
  const preSaleGap = before.gap;
  const uncoveredHours = rows.reduce((sum, row) => sum + row.gap, preSaleGap);
  return { rows, total, savings, count: purchased.length, preSaleGap, uncoveredHours };
}
