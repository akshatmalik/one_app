import { differenceInCalendarDays, format, isMatch, parseISO, subDays } from 'date-fns';
import type { Game } from './types';
import { getTotalHours } from './calculations';

function period(games: Game[], start: string, end: string) {
  const contains = (date?: string) => !!date && date.slice(0, 10) >= start && date.slice(0, 10) <= end;
  const records = games.filter(g => g.status !== 'Wishlist').map(g => {
    const purchased = contains(g.datePurchased);
    const finished = g.status === 'Completed' && contains(g.endDate);
    const total = getTotalHours(g);
    const logs = g.playLogs?.filter(l => contains(l.date) && l.hours > 0) ?? [];
    const paid = purchased && g.price > 0 && !g.acquiredFree;
    return {
      id: g.id, name: g.name, finished, paid, total,
      spent: paid ? g.price : 0,
      hours: logs.reduce((sum, l) => sum + l.hours, 0),
      purchaseHours: paid ? logs.reduce((sum, l) => l.date >= g.datePurchased!.slice(0, 10) ? sum + l.hours : sum, 0) : 0,
      expected: finished && total > 0 && g.expectedHours && g.expectedHours > 0 ? g.expectedHours : null,
    };
  });
  const purchases = records.filter(r => r.paid);
  const spent = purchases.reduce((sum, r) => sum + r.spent, 0);
  const purchaseHours = purchases.reduce((sum, r) => sum + r.purchaseHours, 0);
  const measured = records.filter(r => r.expected != null);
  const error = measured.reduce((sum, r) => sum + Math.abs(r.total - r.expected!), 0);
  const played = records.filter(r => r.hours > 0).sort((a, b) => b.hours - a.hours);
  const finished = records.filter(r => r.finished);
  const unused = purchases.filter(r => !r.purchaseHours);
  return {
    start, end,
    totals: {
      hours: played.reduce((sum, r) => sum + r.hours, 0), spent, finished: finished.length,
      cost: purchaseHours > 0 ? spent / purchaseHours : null,
      unused: unused.reduce((sum, r) => sum + r.spent, 0),
      error: measured.length ? error / measured.length : null,
      purchaseCount: purchases.length, purchaseHours, measuredCount: measured.length,
    },
    evidence: { hours: played, spent: purchases, finished, cost: purchases, unused, error: measured },
  };
}

export function comparePeriods(games: Game[], start: string, end: string) {
  if (!isMatch(start, 'yyyy-MM-dd') || !isMatch(end, 'yyyy-MM-dd') || start > end) return null;
  const first = parseISO(start);
  const days = differenceInCalendarDays(parseISO(end), first) + 1;
  return {
    current: period(games, start, end),
    previous: period(games, format(subDays(first, days), 'yyyy-MM-dd'), format(subDays(first, 1), 'yyyy-MM-dd')),
  };
}
