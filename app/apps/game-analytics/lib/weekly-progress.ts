import { generateWeeklyPlan, parseLocalDate } from './calculations';
import { entryKey, type StoredWeeklyPlan } from './weekly-plan-storage';
import type { Game } from './types';

/** Overlay the current log totals. Never write computed checkmarks into manual state. */
export function withSessionProgress(stored: StoredWeeklyPlan, games: Game[], today?: string): StoredWeeklyPlan {
  const byId = new Map(games.map(game => [game.id, game]));
  const entryState = { ...stored.entryState };
  const entries = stored.entries.map(entry => {
    const game = byId.get(entry.gameId);
    if (!game) return entry;
    const key = entryKey(entry);
    const logged = (game.playLogs ?? [])
      .filter(log => log.date === entry.date && log.hours > 0)
      .reduce((sum, log) => sum + log.hours, 0);
    if (logged > 0) {
      const complete = logged + 1e-6 >= entry.plannedHours;
      entryState[key] = {
        done: !!entryState[key]?.done || complete,
        actualHours: logged,
        fromLogs: complete,
      };
    }
    return { ...entry, gameName: game.name, thumbnail: game.thumbnail };
  }).filter(entry => {
    const from = byId.get(entry.gameId)?.playNotBefore;
    const state = entryState[entryKey(entry)];
    return !today || entry.date < today || !from || entry.date >= from || state?.done || !!state?.actualHours;
  });
  return { ...stored, entries, entryState };
}

export function buildWeek(
  queue: Game[], games: Game[], today: string, weeklyHours: number, existing: StoredWeeklyPlan | null,
): StoredWeeklyPlan {
  // Never replace sessions already played, checked off, or in the past.
  const progress = existing ? withSessionProgress(existing, games) : null;
  const keep = progress?.entries.filter(e => {
    const state = progress.entryState[entryKey(e)];
    return e.date < today || state?.done || state?.actualHours;
  }) ?? [];
  const keepState: StoredWeeklyPlan['entryState'] = {};
  for (const entry of keep) {
    const key = entryKey(entry);
    if (existing?.entryState[key]) keepState[key] = existing.entryState[key];
  }
  const reserved = keep.reduce((sum, entry) => sum + entry.plannedHours, 0);
  const { entries, summary } = generateWeeklyPlan(
    queue, games, Math.max(0, weeklyHours - reserved), parseLocalDate(today), new Set(keep.map(entry => entry.date)),
  );
  return {
    weekStart: summary.weekStart, weekEnd: summary.weekEnd, weeklyHoursBudget: weeklyHours,
    entries: [...keep, ...entries].sort((a, b) => a.date.localeCompare(b.date)),
    entryState: keepState, generatedAt: new Date().toISOString(),
  };
}
