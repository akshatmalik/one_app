import type { Game, PurchaseQueueEntry } from './types';

export function cardHistory(game: Game, today: string) {
  const sessions = (game.playLogs ?? [])
    .filter(log => log.date && log.date <= today && Number.isFinite(log.hours) && log.hours > 0)
    .sort((a, b) => a.date.localeCompare(b.date));
  const events: { label: string; date: string }[] = [];
  function add(label: string, date?: string) {
    if (date && date.slice(0, 10) <= today) events.push({ label, date: date.slice(0, 10) });
  }
  add(game.acquiredFree ? 'Acquired' : 'Purchased', game.datePurchased);
  if (game.startDate) add('Started', game.startDate);
  else if (sessions.length > 1) add('First session', sessions[0].date);
  let hours = 0;
  let milestone: { label: string; date: string } | undefined;
  const thresholds = [10, 25, 50, 100, 200, 500, 1000];
  for (const log of sessions) {
    hours += log.hours;
    while (thresholds.length && hours >= thresholds[0]) {
      milestone = { label: thresholds.shift() + 'h logged', date: log.date };
    }
  }
  if (milestone) events.push(milestone);
  add('Last session', sessions.at(-1)?.date);
  if (game.status === 'Completed') add('Finished', game.endDate);
  if (game.status === 'Abandoned') add('Stopped', game.endDate);
  events.sort((a, b) => a.date.localeCompare(b.date));
  return { events, sessions, average: sessions.length ? hours / sessions.length : 0 };
}

export function cardPrices(entry: PurchaseQueueEntry | undefined, today: string) {
  const expired = !!entry?.offerEndsOn && entry.offerEndsOn < today;
  const history = (entry?.priceHistory ?? [])
    .filter(item => item.date && item.date <= today && Number.isFinite(item.price) && item.price >= 0)
    .sort((a, b) => b.date.localeCompare(a.date));
  return { expired, price: expired ? undefined : entry?.currentPrice, history };
}
