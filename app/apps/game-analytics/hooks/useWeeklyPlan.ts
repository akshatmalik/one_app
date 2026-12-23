'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import { format, startOfWeek } from 'date-fns';
import { Game } from '../lib/types';
import { parseLocalDate, WeeklyPlanEntry } from '../lib/calculations';
import { buildWeek, withSessionProgress } from '../lib/weekly-progress';
import {
  loadWeeklyPlan, saveWeeklyPlan, clearWeeklyPlan, archivePastWeek, planTotals,
  loadWeeklyPlanHistory, entryKey, StoredWeeklyPlan, WeeklyPlanHistoryItem,
} from '../lib/weekly-plan-storage';

export function useWeeklyPlan(
  userId: string | null, queueGames: Game[], allGames: Game[], today: string, weeklyHours: number, ready: boolean,
) {
  const [stored, setStored] = useState<StoredWeeklyPlan | null>(null);
  const [history, setHistory] = useState<WeeklyPlanHistoryItem[]>([]);
  const weekStart = format(startOfWeek(parseLocalDate(today), { weekStartsOn: 1 }), 'yyyy-MM-dd');

  const gamesForArchive = useRef(allGames);
  gamesForArchive.current = allGames;
  useEffect(() => {
    if (!ready) return;
    const previous = loadWeeklyPlan(userId);
    if (previous && previous.weekStart < weekStart) {
      archivePastWeek(userId, withSessionProgress(previous, gamesForArchive.current));
      clearWeeklyPlan(userId);
    }
    setStored(previous?.weekStart === weekStart ? previous : null);
    setHistory(loadWeeklyPlanHistory(userId));
  }, [userId, weekStart, ready]);

  const plan = useMemo(() => stored ? withSessionProgress(stored, allGames, today) : null, [stored, allGames, today]);
  const save = (next: StoredWeeklyPlan) => {
    if (next.weekStart !== weekStart) return;
    setStored(next);
    saveWeeklyPlan(userId, next);
  };
  const draft = () => buildWeek(queueGames, allGames, today, weeklyHours, stored);

  const toggleDone = (entry: WeeklyPlanEntry) => {
    if (!stored) return;
    const key = entryKey(entry);
    const entryState = { ...stored.entryState };
    if (entryState[key]?.done) delete entryState[key];
    else entryState[key] = { done: true, actualHours: entry.plannedHours };
    save({ ...stored, entryState });
  };

  const clearPlan = () => {
    setStored(null);
    clearWeeklyPlan(userId);
  };

  return {
    plan, today, history, hoursBudget: weeklyHours, draft, save, toggleDone, clearPlan,
    adherence: plan ? planTotals(plan).adherence : null,
    lastWeekAdherence: history[0]?.adherence ?? null,
  };
}
