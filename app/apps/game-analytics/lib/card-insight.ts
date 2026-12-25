import { getGameSmartOneLiner } from './calculations';
import { formatReleaseDate } from './release-date';
import { formatSessionDuration } from './session-duration';
import type { GameWithMetrics } from '../hooks/useAnalytics';
import type { Game } from './types';

/** Current play constraints take precedence over a previously generated quip. */
export function cardInsight(game: GameWithMetrics, games: Game[], today: string, aiQuip?: string): string {
  if (game.playNotBefore && game.playNotBefore > today &&
      ['In Progress', 'Not Started', 'Pick Up Later'].includes(game.status)) {
    return 'Play from ' + formatReleaseDate(game.playNotBefore);
  }
  if (game.status === 'In Progress' && game.expectedHours && game.expectedHours > 0) {
    const left = game.expectedHours - game.totalHours;
    if (left <= 0) return 'Length estimate reached. Still playing?';
    const sessions = (game.playLogs ?? []).filter(log => log.hours > 0 && log.date <= today);
    if (sessions.length >= 2 && left <= sessions.reduce((sum, log) => sum + log.hours, 0) / sessions.length) {
      return `~${formatSessionDuration(left)} left · Fits a typical session`;
    }
  }
  if (aiQuip?.trim()) return aiQuip.trim().replace(/\s+/g, ' ');
  if (game.status === 'Wishlist') return 'How does this fit your wish list and budget?';
  return getGameSmartOneLiner(game, games) || 'Explore this game with your Assistant';
}
