import { differenceInCalendarDays, parseISO } from 'date-fns';

export type Unlock = { date: string; hours: number };

/** Deferred queue hours arrive in queue order. A later unlock can't fill an earlier gap. */
export function coverage(from: string, until: string, initial: number, pace: number, unlocks: Unlock[]) {
  const demand = (date: string) => differenceInCalendarDays(parseISO(date), parseISO(from)) * pace / 7;
  let available = initial;
  let gap = 0;
  for (const unlock of unlocks) {
    if (unlock.date <= from || unlock.date > until) continue;
    gap = Math.max(gap, demand(unlock.date) - available);
    available += unlock.hours;
  }
  const needed = demand(until);
  gap = Math.max(gap, needed - available);
  return { gap: gap < 1e-6 ? 0 : gap, carry: Math.max(0, available + gap - needed) };
}
