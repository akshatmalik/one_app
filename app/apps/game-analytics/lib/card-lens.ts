import { format, parseISO, isValid } from 'date-fns';
import type { GameWithMetrics } from '../hooks/useAnalytics';
import type { GameRanking } from './types';
import type { gameForecast } from './timeline-estimator';
import { playHistory } from './continue-playing';
import { formatSessionDuration } from './session-duration';

export const lenses = ['Auto', 'Overview', 'Play', 'Value', 'Rank', 'Plan', 'Memories', 'Purchase'] as const;
export type Lens = typeof lenses[number];

export function resolveLens(lens: Lens, sort: string): Exclude<Lens, 'Auto'> {
  if (lens !== 'Auto') return lens;
  if (sort === 'costPerHour' || sort === 'price') return 'Value';
  if (sort === 'rating') return 'Rank';
  if (sort === 'hours') return 'Play';
  return 'Overview';
}

const price = (amount: number) => '$' + amount.toFixed(2).replace(/\.00$/, '');
const day = (date?: string | null) => date && isValid(parseISO(date)) ? format(parseISO(date), 'MMM d') : '—';

export function lensMetric(lens: ReturnType<typeof resolveLens>, game: GameWithMetrics, today: string,
  forecast: ReturnType<typeof gameForecast>, ranking?: GameRanking) {
  const hours = game.totalHours;
  const wishlist = game.status === 'Wishlist';
  const paid = game.acquiredFree ? 'Free' : game.price > 0 ? price(game.price) : '—';
  switch (lens) {
    case 'Play':
      return { value: Number(hours.toFixed(1)) + 'h', label: 'played', detail: playHistory(game, today).progress };
    case 'Purchase':
      return wishlist ? { value: day(game.releaseDate), label: 'release' }
        : { value: paid, label: 'paid', detail: game.datePurchased ? 'Acquired · ' + game.datePurchased : undefined };
    case 'Value':
      if (wishlist) return { value: game.price > 0 ? price(game.price) : '—', label: 'list price' };
      return hours > 0 && game.price > 0 && !game.acquiredFree
        ? { value: price(game.price / hours), label: 'per hour', detail: paid + ' paid · ' + formatSessionDuration(hours) + ' played' }
        : { value: paid, label: 'paid' };
    case 'Rank':
      return ranking?.battlesCount ? { value: String(Math.round(ranking.eloScore)), label: 'Elo', detail: ranking.wins + ' wins · ' + ranking.losses + ' losses' }
        : { value: game.rating ? String(game.rating) : '—', label: 'rating / 10' };
    case 'Plan':
      return forecast ? { value: day(forecast.estimatedStart), label: forecast.queued ? 'queue start' : 'solo start' } : undefined;
    case 'Memories': {
      const history = playHistory(game, today);
      return { value: String(history.sessions), label: history.sessions === 1 ? 'session' : 'sessions',
        detail: [history.recent, history.average ? formatSessionDuration(history.average) + ' average' : ''].filter(Boolean).join(' · ') || undefined };
    }
    default: return undefined;
  }
}
