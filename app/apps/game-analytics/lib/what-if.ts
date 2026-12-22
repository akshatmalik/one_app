import type { Game } from './types';
import { buildPlaythroughTimeline, type TimelineSegment } from './timeline-estimator';
import { safeParseJSON } from './ai-json';

export function shortestFirst(timeline: TimelineSegment[]) {
  return [...timeline].sort((a, b) => a.remainingHours - b.remainingHours).map(row => row.game.id);
}

function isPermutation(ids: unknown, allowed: string[]): ids is string[] {
  const expected = new Set(allowed);
  return Array.isArray(ids) && ids.length === allowed.length &&
    ids.every(id => expected.delete(id));
}

export function parseSuggestion(raw: string, allowed: string[]) {
  const plan = safeParseJSON<{ order?: unknown; reason?: unknown } | null>(raw.trim(), null);
  if (!isPermutation(plan?.order, allowed) || typeof plan?.reason !== 'string' || !plan.reason.trim()) return null;
  return { order: plan.order, reason: plan.reason.trim().slice(0, 240) };
}

// The visible queue floats finished games to the end or hides them entirely.
// Refill only the simulated slots in the original persisted sequence.
export function fullQueueOrder(allGames: Game[], activeIds: string[], order: string[]) {
  const stored = allGames.filter(g => g.queuePosition !== undefined)
    .sort((a, b) => a.queuePosition! - b.queuePosition!);
  const active = new Set(activeIds);
  const slots = stored.filter(g => active.has(g.id) && g.status !== 'Completed' && g.status !== 'Abandoned');
  if (!isPermutation(order, activeIds) || slots.length !== activeIds.length ||
      slots.some((game, i) => game.id !== activeIds[i])) {
    throw new Error('Queue changed. Review the new order before applying.');
  }
  let next = 0;
  return stored.map(g => active.has(g.id) ? order[next++] : g.id);
}

export function daysBetween(start: Date, end: Date) {
  return Math.round((end.getTime() - start.getTime()) / 86400000);
}

export function compareQueue(
  baseline: TimelineSegment[], order: string[], weeklyHours: number,
  today: Date, allGames: Game[], deadline: Date,
) {
  const current = new Map(baseline.map(row => [row.game.id, row]));
  if (!isPermutation(order, [...current.keys()])) throw new Error('Invalid preview order');
  const games = order.map(id => current.get(id)!.game);
  const preview = buildPlaythroughTimeline(games, weeklyHours, today, allGames);
  const rows = preview.map(row => {
    const original = current.get(row.game.id)!;
    return { ...row, originalEnd: original.endDate, shift: daysBetween(original.endDate, row.endDate) };
  });
  const count = (timeline: TimelineSegment[]) => timeline.filter(row => daysBetween(row.endDate, deadline) >= 0).length;
  return { rows, currentCount: count(baseline), previewCount: count(preview) };
}
