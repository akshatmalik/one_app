import type { GameWithMetrics } from '../hooks/useAnalytics';
import { playHistory } from './continue-playing';
import { formatSessionDuration } from './session-duration';
import { formatReleaseDate } from './release-date';

export function cardFace(game: GameWithMetrics, today: string) {
  const history = playHistory(game, today);
  const length = game.expectedHours ?? 0;
  const hours = game.totalHours >= 1 ? Number(game.totalHours.toFixed(1)) + 'h' : formatSessionDuration(game.totalHours);
  const sessionCount = history.sessions + (history.sessions === 1 ? ' session' : ' sessions');
  const join = (...parts: (string | undefined)[]) => parts.filter(Boolean).join(' · ');
  const progress = length > game.totalHours ? Math.min(99, Math.round(100 * game.totalHours / length)) : null;
  const completed = game.status === 'Completed';
  const finished = completed || game.status === 'Abandoned';
  const deferred = !!game.playNotBefore && game.playNotBefore > today && !finished;
  const actions = game.status === 'Wishlist' ? 'purchase' : finished ? 'history' : deferred ? 'deferred'
    : game.status === 'In Progress' ? 'playing' : 'start';
  const played = { value: hours, label: 'played' };
  function overview() {
    if (game.status === 'Wishlist') return {
      value: length ? formatSessionDuration(length) : '—', label: 'est. length',
      detail: game.releaseDate ? 'Release · ' + formatReleaseDate(game.releaseDate) : game.releaseDateStatus === 'released' ? 'Released' : 'Release date TBA',
    };
    if (finished) return {
      ...(game.rating ? { value: String(game.rating), label: 'rating / 10' } : played),
      detail: join(game.endDate ? (completed ? 'Finished ' : 'Stopped ') + formatReleaseDate(game.endDate) : undefined,
        game.rating ? hours + ' played' : undefined, history.sessions ? sessionCount : undefined) || game.status,
    };
    if (game.status === 'Not Started') return {
      value: length ? formatSessionDuration(length) : '—', label: 'est. length',
      detail: game.queuePosition != null ? 'Up Next · #' + game.queuePosition : deferred ? 'On hold' : 'Available in Library',
    };
    return {
      ...(progress != null ? { value: progress + '%', label: 'est. progress' } : played),
      detail: join(progress != null ? history.progress : history.recent, progress != null ? history.recent : undefined) || sessionCount,
    };
  }
  const sessionsLeft = length > game.totalHours && history.sessions >= 2 && !finished && game.status !== 'Wishlist'
    ? Math.ceil((length - game.totalHours) / history.average) : null;
  return { ...overview(), actions, sessionsLeft, progress: completed ? 100 : finished || game.status === 'Wishlist' ? null : progress };
}

/** Only intentional horizontal swipes open a panel. Neither direction writes data. */
export function cardSwipe(dx: number, dy: number, canLog: boolean) {
  if (Math.abs(dy) > 30 || Math.abs(dx) < 72) return null;
  return dx > 0 && canLog ? 'log' : 'flip';
}
