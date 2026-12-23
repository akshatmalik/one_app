'use client';

import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Loader2, RotateCcw, Sparkles } from 'lucide-react';
import clsx from 'clsx';
import type { Game } from '../lib/types';
import type { EstimatorSettings } from '../lib/estimator-settings';
import { addDays, type TimelineSegment, type UpcomingRelease } from '../lib/timeline-estimator';
import { compareQueue, daysBetween, fullQueueOrder, shortestFirst } from '../lib/what-if';
import { suggestOrder } from '../lib/ai-queue-suggestion';

interface Props {
  timeline: TimelineSegment[];
  allGames: Game[];
  releases: UpcomingRelease[];
  today: Date;
  settings: EstimatorSettings;
  onApplyOrder: (ids: string[]) => Promise<void>;
}

const button = 'inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium bg-white/5 hover:bg-white/10 disabled:opacity-40';
const formatter = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: '2-digit' });

export function QueuePreview({ timeline, allGames, releases, today, settings, onApplyOrder }: Props) {
  const date = (d: Date) => formatter.format(d);
  const ids = useMemo(() => timeline.map(row => row.game.id), [timeline]);
  const [draft, setDraft] = useState<string[] | null>(null);
  const [pace, setPace] = useState<string | null>(null);
  const [target, setTarget] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState<'ai' | 'apply' | null>(null);
  const [locked, setLocked] = useState<string[]>([]);
  const order = draft ?? ids;
  function preserveLocks(next: string[]) {
    const unlocked = next.filter(id => !locked.includes(id));
    let index = 0;
    return order.map(id => locked.includes(id) ? id : unlocked[index++]);
  }
  const changed = order.some((id, i) => id !== ids[i]);
  const hours = Number(pace ?? settings.weeklyHours);
  const valid = hours >= 0.1 && hours <= 168;
  const upcoming = releases.filter(r => r.date > today).sort((a, b) => +a.date - +b.date);
  const release = upcoming.find(r => r.id === (target ?? upcoming[0]?.id));
  const deadline = release?.date ?? addDays(today, 30);
  const deadlineTime = deadline.getTime();
  const previewHours = valid ? hours : settings.weeklyHours;
  const { rows, currentCount, previewCount } = useMemo(() => compareQueue(
    timeline, order, previewHours, today, allGames, new Date(deadlineTime),
  ), [timeline, order, previewHours, today, allGames, deadlineTime]);

  function changeOrder(next: string[] | null) {
    setDraft(next);
    setMessage('');
  }

  function move(i: number, delta: number) {
    const next = [...order];
    [next[i], next[i + delta]] = [next[i + delta], next[i]];
    changeOrder(next);
  }

  async function suggest() {
    setBusy('ai');
    setMessage('');
    try {
      const plan = await suggestOrder(timeline, hours, daysBetween(today, deadline));
      if (!plan) throw new Error('Invalid plan');
      setDraft(preserveLocks(plan.order));
      setMessage(locked.length ? 'Applied AI suggestions to unlocked positions in this preview.' : plan.reason);
    } catch {
      setDraft(preserveLocks(shortestFirst(timeline)));
      setMessage('AI couldn’t suggest a valid order. Previewing shortest first instead.');
    } finally {
      setBusy(null);
    }
  }

  async function apply() {
    setBusy('apply');
    setMessage('');
    try {
      await onApplyOrder(fullQueueOrder(allGames, ids, order));
      setDraft(null);
    } catch {
      setMessage('Couldn’t save the order. Check your queue and try again.');
    } finally {
      setBusy(null);
    }
  }

  return (
    <fieldset id="queue-preview" disabled={!!busy} className="scroll-mt-24 min-w-0 rounded-2xl border border-purple-400/20 bg-gradient-to-br from-purple-500/10 to-cyan-500/[0.03] p-3 sm:p-5 space-y-4 text-white/85">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-semibold text-white">Compare plans</h3>
        <button className={button} onClick={() => { changeOrder(null); setPace(null); setTarget(null); setLocked([]); }}>
          <RotateCcw size={13} /> Reset
        </button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 text-xs">
        <div>
          <label htmlFor="preview-pace" className="text-white/60">Preview hours per week</label>
          <div className="flex flex-wrap gap-1 mt-1">
            <input id="preview-pace" type="number" step="any" min="0.1" max="168" value={pace ?? settings.weeklyHours}
              aria-invalid={!valid} onChange={e => { setPace(e.target.value); setMessage(''); }}
              className="w-20 rounded-lg bg-black/30 px-2 py-2 border border-white/15" />
            {[...new Set([settings.lowPace, settings.weeklyHours, settings.highPace])].map(h =>
              <button key={h} className={clsx(button, h === hours && 'text-purple-200 ring-1 ring-purple-400/50')}
                onClick={() => { setPace(String(h)); setMessage(''); }}>{h}h</button>)}
          </div>
          {!valid && <p className="text-amber-300 mt-1">Enter 0.1–168 hours. Showing your saved pace.</p>}
        </div>
        <label className="min-w-0 text-white/60">Finish by
          <select className="block w-full mt-1 p-2 rounded-lg bg-[#171522] border border-white/15 text-white/90"
            value={release?.id ?? ''} onChange={e => { setTarget(e.target.value); setMessage(''); }}>
            {upcoming.map(r => <option key={r.id} value={r.id}>{r.name} · {date(r.date)}</option>)}
            <option value="">Next 30 days · {date(addDays(today, 30))}</option>
          </select>
        </label>
      </div>
      {ids.length > 1 && (
        <div className="flex flex-wrap gap-2">
          <button className={button} onClick={() => changeOrder(null)}>Current order</button>
          <button className={button} onClick={() => changeOrder(shortestFirst(timeline))}>Shortest first</button>
          <button className={clsx(button, 'text-purple-200')} disabled={!valid || ids.length - locked.length < 2} onClick={suggest}>
            {busy === 'ai' ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
            {busy === 'ai' ? 'Planning…' : 'Suggest with AI'}
          </button>
        </div>
      )}
      {message && <p role="status" className="text-xs text-purple-100 break-words">{message}</p>}
      <div aria-live="polite" className="grid grid-cols-2 gap-2 text-xs">
        {[{ title: 'Current', count: currentCount, end: timeline[timeline.length - 1].endDate, h: settings.weeklyHours },
          { title: 'Preview', count: previewCount, end: rows[rows.length - 1].endDate, h: previewHours },
        ].map(({ title, count, end, h }) => (
          <div key={title} className={clsx('p-3 rounded-xl space-y-1', title === 'Preview' ? 'bg-purple-400/15' : 'bg-black/20')}>
            <p>{title} · {h}h/wk</p>
            <p className="font-semibold text-white"><span className="text-xl">{count}/{ids.length}</span> by {date(deadline)}</p>
            <p className="text-white/60">Queue ends {date(end)}</p>
          </div>
        ))}
      </div>
      <ol className="divide-y divide-white/10">
        {rows.map(({ game, remainingHours, isEstimatedLength, originalEnd, endDate, shift }, i) => (
          <li key={game.id} className="flex items-center gap-2 py-2 text-xs">
            <span className="text-purple-300 tabular-nums">{i + 1}</span>
            {game.thumbnail && <img src={game.thumbnail} alt="" loading="lazy" className="hidden sm:block w-10 h-10 rounded-lg object-cover" />}
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-white break-words">{game.name}</p>
              <p className="text-white/60">{isEstimatedLength && '~'}{Number(remainingHours.toFixed(1))}h left</p>
              {ids.length > 1 && <label className="inline-flex items-center gap-1 py-1 text-purple-200">
                <input type="checkbox" aria-label={`Lock ${game.name} for AI`} checked={locked.includes(game.id)}
                  onChange={e => setLocked(e.target.checked ? [...locked, game.id] : locked.filter(id => id !== game.id))} />
                Lock for AI
              </label>}
            </div>
            <div className="text-right">
              {shift !== 0 && <p className="text-white/50">Was {date(originalEnd)}</p>}
              <p>{date(endDate)}</p>
              {shift !== 0 && <p className={shift < 0 ? 'text-emerald-300' : 'text-amber-300'}>
                {Math.abs(shift)}d {shift < 0 ? 'earlier' : 'later'}
              </p>}
            </div>
            {ids.length > 1 && <div className="flex flex-col sm:flex-row">
              <button aria-label={`Move ${game.name} up`} disabled={i === 0} className="p-2 rounded-lg hover:bg-white/10 disabled:opacity-20" onClick={() => move(i, -1)}><ArrowUp size={16} /></button>
              <button aria-label={`Move ${game.name} down`} disabled={i === ids.length - 1} className="p-2 rounded-lg hover:bg-white/10 disabled:opacity-20" onClick={() => move(i, 1)}><ArrowDown size={16} /></button>
            </div>}
          </li>
        ))}
      </ol>
      {ids.length > 1 && <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-white/60">Only the order will change. Your saved pace stays at {settings.weeklyHours}h/wk.</p>
        <button disabled={!changed || !valid} className="rounded-lg bg-purple-600 hover:bg-purple-500 disabled:opacity-40 px-4 py-2 text-sm font-medium text-white"
          onClick={apply}>{busy === 'apply' ? 'Saving…' : 'Apply order to Up Next'}</button>
      </div>}
    </fieldset>
  );
}
