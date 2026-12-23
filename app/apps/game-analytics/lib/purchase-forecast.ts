import { differenceInCalendarDays, format } from 'date-fns';
import { getTotalHours } from './calculations';
import { purchaseMatches } from './purchase';
import { addDays, DEFAULT_EXPECTED_HOURS, getRemainingHours } from './timeline-estimator';
import type { Game, PurchaseQueueEntry } from './types';

interface ForecastInputs {
  today: Date;
  target: Date;
  weeklyHours: number;
  queue: Game[];
  games: Game[];
  watchEntries: PurchaseQueueEntry[];
  availableBudget: number | null;
}

export function purchaseForecast({ today, target, weeklyHours, queue, games, watchEntries, availableBudget }: ForecastInputs) {
  const date = format(today, 'yyyy-MM-dd');
  const days = Math.max(0, differenceInCalendarDays(target, today));
  const required = days * weeklyHours / 7;
  const owned = queue.filter(g => !['Completed', 'Abandoned', 'Wishlist'].includes(g.status));
  const queueHours = owned.reduce((sum, game) => sum + getRemainingHours(game, games), 0);
  const finish = (hours: number) => addDays(today, Math.ceil(hours * 7 / weeklyHours));
  const gap = Math.max(0, required - queueHours);
  const lengths = games.filter(g => g.status === 'Completed').map(getTotalHours).filter(h => h > 0).sort((a, b) => a - b);
  const mid = Math.floor(lengths.length / 2);
  const typical = lengths.length ? (lengths[mid] + lengths[Math.floor((lengths.length - 1) / 2)]) / 2 : DEFAULT_EXPECTED_HOURS;
  const backlog = games.filter(g => (g.status === 'Not Started' || g.status === 'In Progress') &&
    !queue.some(q => q.id === g.id)).map(game => ({ game, hours: getRemainingHours(game, games) }))
    .filter(item => item.hours > 0).sort((a, b) => Math.abs(a.hours - gap) - Math.abs(b.hours - gap));
  const backlogHours = backlog.reduce((sum, item) => sum + item.hours, 0);

  let spend = 0;
  let added = 0;
  const picks: { entry: PurchaseQueueEntry; hours: number; price: number; playOn: Date }[] = [];
  const wait: { entry: PurchaseQueueEntry; reason: string }[] = [];
  const candidates = watchEntries.filter(e => !e.purchased).sort((a, b) =>
    (a.buyByDate || '9999').localeCompare(b.buyByDate || '9999') || a.priority - b.priority);
  for (const entry of candidates) {
    const matches = purchaseMatches(entry, games);
    const price = entry.currentPrice;
    const playOn = finish(queueHours + added);
    const release = entry.releaseDate?.slice(0, 10);
    const reason =
      matches.some(g => g.status !== 'Wishlist') ? 'Already owned' :
      matches.length > 1 ? 'Check library match' :
      entry.intent === 'deferred' || entry.intent === 'maybe' || entry.isMaybe ||
      entry.purchaseDecision === 'potential' || entry.purchaseDecision === 'reconsider' ? 'Not committed' :
      entry.offerEndsOn && entry.offerEndsOn < date ? 'Offer expired' :
      release && release > date ? 'Releases ' + release :
      entry.buyByDate && entry.buyByDate < date ? 'Review past deadline' :
      price == null || !Number.isFinite(price) || price < 0 ? 'Check current price' :
      !release && matches[0]?.releaseDateStatus === 'tba' ? 'Release date unknown' :
      entry.targetPrice != null && price > entry.targetPrice ? 'Wait for $' + entry.targetPrice.toFixed(2) :
      entry.targetDiscountPercent && entry.targetPrice == null ? 'Verify ' + entry.targetDiscountPercent + '% off' :
      (entry.purchaseDecision === 'sale' || entry.purchaseDecision === 'discount') && entry.targetPrice == null ? 'Wait for sale' :
      availableBudget != null && spend + price > availableBudget + 0.00001 ? 'Outside remaining budget' :
      added >= gap ? 'Enough playtime already' : '';
    if (reason || price == null) {
      wait.push({ entry, reason });
      continue;
    }
    const hours = matches[0]?.expectedHours || typical;
    picks.push({ entry, price, hours, playOn });
    spend += price;
    added += hours;
  }
  return {
    queueHours, queueEnd: finish(queueHours), days, required, gap, typical,
    needed: Math.ceil(gap / typical), backlog, backlogHours, picks, spend, wait,
    added, projectedEnd: finish(queueHours + added), remaining: Math.max(0, gap - added),
  };
}
