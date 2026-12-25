'use client';

import { useState } from 'react';
import { ArrowUpRight, CalendarDays, Flag, Loader2, Radar, Sparkles } from 'lucide-react';
import { format } from 'date-fns';
import { parseLocalDate } from '../lib/calculations';
import { formatHours } from '../lib/format';
import type { CoachSnapshot } from '../lib/coach-context';
import { type DailyBrief, generateDailyBrief } from '../lib/daily-brief';
import type { GamingView } from './GamingNavigation';

interface Props {
  snapshot: CoachSnapshot;
  onSelect: (view: GamingView) => void;
}

export function TodayPlan({ snapshot, onSelect }: Props) {
  const [brief, setBrief] = useState<DailyBrief | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function requestBrief() {
    setBusy(true);
    setFailed(false);
    try {
      setBrief(await generateDailyBrief(snapshot));
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  const { activity, weeklyHours, week, today, queue, nextRelease } = snapshot;
  const nextSession = week?.find(entry => !entry.done && entry.date >= today);
  const shortDate = (date: string) => format(parseLocalDate(date), 'MMM d');
  const cards = [
    {
      label: 'This week', icon: CalendarDays, color: 'text-emerald-300', view: 'up-next',
      title: `${formatHours(activity.weekHours)} played · ${formatHours(weeklyHours)} pace`,
      detail: nextSession
        ? `${nextSession.date === today ? 'Today' : shortDate(nextSession.date)} · ${nextSession.name} · ${formatHours(nextSession.plannedHours)}`
        : week?.length ? `${week.filter(e => e.done).length} of ${week.length} sessions done` : 'Plan your week in Up Next',
      tip: brief?.tonight,
    },
    {
      label: 'Next finish', icon: Flag, color: 'text-violet-300', view: 'estimator',
      title: queue[0]?.name ?? 'Build a play queue',
      detail: queue[0]?.estimatedFinish ? `Around ${shortDate(queue[0].estimatedFinish)} · ${formatHours(queue[0].remainingHours)} left` : queue[0] ? 'Estimated length reached' : 'Preview finish dates',
      tip: brief?.queue,
    },
    {
      label: 'Next release', icon: Radar, color: 'text-cyan-300', view: nextRelease?.source === 'Buy Queue' ? 'buy-queue' : 'release-radar',
      title: nextRelease?.name ?? 'Track a release',
      detail: nextRelease ? `${shortDate(nextRelease.date)} · ${nextRelease.source}` : 'Open Release Radar',
      tip: brief?.release,
    },
  ] as const;

  return (
    <section className="rounded-2xl border border-white/10 bg-white/[0.02]">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-3">
        <h3 className="text-sm font-medium text-white/85">Your plan</h3>
        <button onClick={requestBrief} disabled={busy} className="flex items-center gap-1.5 rounded-lg bg-violet-400/10 px-3 py-2 text-xs font-medium text-violet-200 hover:bg-violet-400/20">
          {busy ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
          {busy ? 'Preparing…' : brief ? 'Refresh AI brief' : 'Get AI brief'}
        </button>
      </div>
      {failed && <p role="status" className="px-4 pt-2 text-xs text-amber-200">AI brief unavailable. Your saved plan is still here.</p>}
      <div className="grid gap-1 p-2 sm:grid-cols-3" aria-live="polite">
        {cards.map(({ label, icon: Icon, color, view, title, detail, tip }) => (
          <button key={label} onClick={() => onSelect(view)} className="flex min-w-0 flex-col gap-1 rounded-xl p-2 text-left transition-colors hover:bg-white/5">
            <span className={`flex w-full items-center gap-1.5 text-xs ${color}`}>
              <Icon size={14} /> {label}<ArrowUpRight size={13} className="ml-auto text-white/45" />
            </span>
            <span className="w-full truncate text-sm font-medium text-white/90">{title}</span>
            <span className="w-full truncate text-xs text-white/60">{detail}</span>
            {tip && <span className="mt-1 w-full break-words text-xs leading-relaxed text-violet-200">{tip}</span>}
          </button>
        ))}
      </div>
    </section>
  );
}
