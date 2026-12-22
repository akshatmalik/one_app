'use client';

import { useState } from 'react';
import { CalendarDays, CalendarPlus, RefreshCw, CheckCircle2, Circle, X, ChevronDown } from 'lucide-react';
import clsx from 'clsx';
import { entryKey, planTotals } from '../lib/weekly-plan-storage';
import { formatHours } from '../lib/format';
import type { useWeeklyPlan } from '../hooks/useWeeklyPlan';
import type { Game } from '../lib/types';
import { AIWeekDraft } from './AIWeekDraft';

interface WeeklyPlanPanelProps {
  weeklyPlan: ReturnType<typeof useWeeklyPlan>;
  queue: Game[];
  games: Game[];
  hasCandidates: boolean;
  onOpenCalendar: () => void;
  onOpenGame: (gameId: string) => void;
}

export function WeeklyPlanPanel({
  weeklyPlan, queue, games, hasCandidates, onOpenCalendar, onOpenGame,
}: WeeklyPlanPanelProps) {
  const { plan, today, hoursBudget, toggleDone, clearPlan, adherence, lastWeekAdherence } = weeklyPlan;
  const [collapsed, setCollapsed] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  if (!hasCandidates && !plan) return null;

  return (
    <section className="overflow-hidden rounded-xl border border-emerald-500/20 bg-gradient-to-br from-emerald-500/[0.06] via-transparent to-transparent">
      <button
        onClick={() => setCollapsed(c => !c)}
        className="flex w-full items-center justify-between gap-3 px-4 py-3"
        aria-expanded={!collapsed}
      >
        <span className="flex min-w-0 items-center gap-2.5 text-left">
          <CalendarDays size={18} className="shrink-0 text-emerald-400" />
          <span>
            <span className="block text-sm font-semibold text-white">This week’s plan</span>
            <span className="block text-xs text-white/60">
              {plan
                ? `${adherence}% of ${formatHours(planTotals(plan).planned)} complete · ${plan.entries.length} sessions`
                : `Plan from today through Sunday at ${formatHours(hoursBudget)}/week`}
              {lastWeekAdherence != null && ` · ${lastWeekAdherence}% last week`}
            </span>
          </span>
        </span>
        <ChevronDown size={16} className={clsx('shrink-0 text-white/50 transition-transform', !collapsed && 'rotate-180')} />
      </button>

      {!collapsed && (
        <div className="space-y-3 px-4 pb-4">
          {plan && (
            <>
              <progress className="block h-1 w-full accent-emerald-400" aria-label="Weekly progress" value={adherence ?? 0} max={100} />
              <div className="space-y-1.5">
                {plan.entries.map(entry => {
                  const key = entryKey(entry);
                  const state = plan.entryState[key];
                  const isToday = entry.date === today;
                  const game = games.find(g => g.id === entry.gameId);
                  return (
                    <div key={key} className={clsx(
                      'flex items-center gap-2 rounded-lg border px-2 py-1.5',
                      isToday ? 'border-emerald-400/30 bg-emerald-500/10' : 'border-white/5 bg-white/[0.02]',
                    )}>
                      <button
                        onClick={() => toggleDone(entry)}
                        disabled={!!state?.fromLogs}
                        className="shrink-0 rounded-lg p-1.5 enabled:hover:bg-white/10"
                        aria-pressed={!!state?.done}
                        aria-label={`${state?.fromLogs ? 'Logged' : 'Mark complete'} · ${entry.day} · ${entry.gameName}`}
                        title={state?.fromLogs ? 'Completed from your play log' : 'Toggle completion without changing your logs'}
                      >
                        {state?.done ? <CheckCircle2 size={18} className="text-emerald-400" /> : <Circle size={18} className="text-white/40" />}
                      </button>
                      <button className="min-w-0 flex-1 text-left enabled:hover:underline" disabled={!game} onClick={() => onOpenGame(entry.gameId)}>
                        <span className="flex items-baseline gap-2">
                          <span className="shrink-0 text-[10px] font-semibold uppercase text-white/60">{isToday ? 'Today' : entry.day}</span>
                          <span className={clsx('truncate text-sm font-medium', state?.done ? 'text-white/50 line-through' : 'text-white/90')}>
                            {entry.gameName}
                          </span>
                        </span>
                        <span className="block text-xs text-white/50">
                          {!game ? 'No longer in library' : state?.fromLogs ? 'Logged' : state?.done ? 'Checked off' : entry.reason}
                        </span>
                      </button>
                      <span className="shrink-0 text-xs font-medium tabular-nums text-emerald-200">
                        {state?.actualHours && (!state.done || state.fromLogs) ? `${formatHours(state.actualHours)} / ` : ''}
                        {formatHours(entry.plannedHours)}
                      </span>
                    </div>
                  );
                })}
              </div>
              <p className="text-xs text-white/55">
                Logs count on the scheduled day. Check off a session manually to leave your playtime unchanged.
              </p>
            </>
          )}
          <div className="flex flex-wrap gap-2 text-xs font-medium">
            {hasCandidates && (
              <button
                onClick={() => { weeklyPlan.save(weeklyPlan.draft()); setConfirmClear(false); }}
                className="flex items-center gap-1.5 rounded-lg bg-emerald-500/20 px-3 py-2.5 text-emerald-200 hover:bg-emerald-500/30"
              >
                {plan ? <RefreshCw size={14} /> : <CalendarDays size={14} />}
                {plan ? `Replan at ${formatHours(hoursBudget)}/wk` : 'Plan my week'}
              </button>
            )}
            {plan && (
              <>
                <button onClick={onOpenCalendar} className="flex items-center gap-1.5 rounded-lg bg-white/5 px-3 py-2.5 text-white/75 hover:bg-white/10">
                  <CalendarPlus size={14} /> Calendar
                </button>
                <button
                  onClick={() => {
                    if (confirmClear) clearPlan();
                    setConfirmClear(!confirmClear);
                  }}
                  className="flex items-center gap-1 rounded-lg px-2 py-2 text-white/60 hover:bg-red-500/10 hover:text-red-300"
                >
                  <X size={12} /> {confirmClear ? 'Confirm clear' : 'Clear'}
                </button>
                {confirmClear && <button onClick={() => setConfirmClear(false)} className="text-white/70">Cancel</button>}
              </>
            )}
          </div>
          {hasCandidates && <AIWeekDraft weeklyPlan={weeklyPlan} queue={queue} games={games} />}
        </div>
      )}
    </section>
  );
}
