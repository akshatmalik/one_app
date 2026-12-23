import type { GameWithMetrics } from '../hooks/useAnalytics';
import { createChemistryScorer, parseLocalDate, type GameChemistryResult } from './calculations';
import { entryKey, type StoredWeeklyPlan } from './weekly-plan-storage';

export interface TonightPick {
  game: GameWithMetrics;
  score: number;
  reason: string;
  fit: string;
  avgMinutes: number | null;
  plannedMinutes: number | null;
  latestNote?: string;
  latestNoteDate?: string;
  chemistryGrade: GameChemistryResult['grade'];
}

export function rankTonight(
  games: GameWithMetrics[],
  plan: StoredWeeklyPlan | null,
  today: string,
  minutes: number,
): TonightPick[] {
  const chemistryFor = createChemistryScorer(games, parseLocalDate(today));
  const planned = new Map<string, number>();
  if (plan && plan.weekStart <= today && today <= plan.weekEnd && Array.isArray(plan.entries)) {
    for (const entry of plan.entries) {
      if (entry.date === today && !plan.entryState?.[entryKey(entry)]?.done && entry.plannedHours > 0) {
        const logged = plan.entryState?.[entryKey(entry)]?.actualHours ?? 0;
        planned.set(entry.gameId, Math.max(1, Math.round((entry.plannedHours - logged) * 60)));
      }
    }
  }

  const picks: TonightPick[] = [];
  for (const game of games) {
    if (game.playNotBefore && game.playNotBefore > today) continue;
    if (game.status !== 'In Progress' && game.status !== 'Pick Up Later' && game.status !== 'Not Started') continue;
    const chemistry = chemistryFor(game);
    let latest = '';
    let latestNote: string | undefined;
    let latestNoteDate: string | undefined;
    let hours = 0;
    let sessions = 0;
    for (const log of game.playLogs ?? []) {
      if (log.date > today) continue;
      if (log.date > latest) latest = log.date;
      if (log.notes?.trim() && (!latestNoteDate || log.date >= latestNoteDate)) {
        latestNote = log.notes.trim();
        latestNoteDate = log.date;
      }
      if (log.hours > 0) {
        hours += log.hours;
        sessions++;
      }
    }

    // Compare calendar dates, including across daylight saving changes.
    const days = latest ? (Date.parse(today) - Date.parse(latest)) / 86_400_000 : null;
    const plannedMinutes = planned.get(game.id) ?? null;
    const avgMinutes = sessions ? Math.max(1, Math.round(hours * 60 / sessions)) : null;
    const estimate = plannedMinutes ?? avgMinutes;
    const position = game.queuePosition;
    const continuing = game.status === 'In Progress';
    let score = chemistry.score;
    if (continuing) score += 14;
    if (game.status === 'Pick Up Later') score += 18;
    if (days === 0) score += 6;
    else if (days === 1) score += 10;
    else if (days !== null && days > 60) score -= 12;
    else if (days !== null && days > 14 && continuing) score -= 8;
    if (game.rating >= 8 && game.totalHours < 30) score += 5;
    if (position != null) score += 8 + 24 / Math.max(position, 1);

    // A scheduled session takes precedence when it fits. Leave room for a
    // shorter alternative when today's plan would run past the time budget.
    let fit = 'No session history yet';
    if (estimate !== null) {
      const duration = plannedMinutes !== null ? 'planned' : 'average';
      const over = estimate - minutes;
      fit = `${estimate} min ${duration} · ${over > 0 ? `${over} min over` : 'Fits'}`;
      if (over > 0) score -= Math.min(72, 14 + 50 * over / minutes);
      else score += 12 + 16 * estimate / minutes;
      if (plannedMinutes !== null) score += over > 0 ? 12 : 70;
    }

    const reasons: string[] = [];
    if (plannedMinutes !== null) reasons.push('On today’s plan');
    if (position != null) reasons.push(`#${position} in Up Next`);
    if (!reasons.length) {
      if (game.status === 'Pick Up Later') reasons.push('You saved this to resume later');
      else if (days === 0) reasons.push('Keep today’s session going');
      else if (days === 1) reasons.push('Continue from yesterday');
      else if (continuing && days !== null) reasons.push(`Last played ${days} days ago`);
      else if (continuing) reasons.push('Already in progress');
      else reasons.push(chemistry.justification);
    }
    picks.push({
      game, score, reason: reasons.join(' · '), fit, avgMinutes, plannedMinutes,
      latestNote, latestNoteDate, chemistryGrade: chemistry.grade,
    });
  }
  return picks.sort((a, b) => b.score - a.score).slice(0, 5);
}
