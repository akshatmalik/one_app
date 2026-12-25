import type { GameWithMetrics } from '../hooks/useAnalytics';
import type { PlayLog } from './types';
import { formatSessionDuration } from './session-duration';

export function playHistory(game: GameWithMetrics, today: string) {
  let last: PlayLog | undefined;
  let sessions = 0;
  let hours = 0;
  for (const log of game.playLogs ?? []) {
    if (!log.date || log.date > today || !(log.hours > 0)) continue;
    if (!last || log.date >= last.date) last = log;
    sessions++;
    hours += log.hours;
  }
  const date = last?.date || (game.startDate && game.startDate <= today ? game.startDate : '');
  const days = (Date.parse(today) - Date.parse(date)) / 86_400_000;
  const when = days === 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`;
  const recent = last ? `${formatSessionDuration(last.hours)} ${when}` : date ? `Started ${when}` : '';
  const total = formatSessionDuration(game.totalHours);
  const remaining = (game.expectedHours ?? 0) - game.totalHours;
  const progress = remaining > 0
    ? `${total} played · ~${formatSessionDuration(remaining)} left`
    : `${total} played${sessions ? ` · ${sessions} session${sessions === 1 ? '' : 's'}` : ''}`;
  return { date, recent, progress, sessions, average: sessions ? hours / sessions : 0 };
}

export function recentPlaying(games: GameWithMetrics[], today: string) {
  return games.filter(g => g.status === 'In Progress' && (!g.playNotBefore || g.playNotBefore <= today))
    .map(game => ({ game, ...playHistory(game, today) }))
    .sort((a, b) => b.date.localeCompare(a.date) || b.game.updatedAt.localeCompare(a.game.updatedAt))
    .slice(0, 3);
}
