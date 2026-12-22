'use client';

import { useState } from 'react';
import { Loader2, Sparkles } from 'lucide-react';
import type { useWeeklyPlan } from '../hooks/useWeeklyPlan';
import type { Game } from '../lib/types';
import type { StoredWeeklyPlan } from '../lib/weekly-plan-storage';
import { generateWeekDraft } from '../lib/ai-week-draft';

interface Props {
  weeklyPlan: ReturnType<typeof useWeeklyPlan>;
  queue: Game[];
  games: Game[];
}

const action = 'inline-flex gap-1.5 items-center rounded-lg px-3 py-2 text-xs font-medium bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-50';

export function AIWeekDraft(props: Props) {
  const [open, setOpen] = useState(false);
  if (!open) return (
    <button type="button" className={action} onClick={() => setOpen(true)}>
      <Sparkles size={14} /> AI plan
    </button>
  );

  // Remount the editor on changes so late responses cannot replace a newer plan.
  const { weeklyPlan, queue, games } = props;
  const version = JSON.stringify([
    weeklyPlan.today, weeklyPlan.hoursBudget, weeklyPlan.plan,
    queue.map(g => [g.id, g.status, g.name, g.queuePosition]),
    games.map(g => [g.id, g.updatedAt, g.playLogs?.map(log => [log.date, log.hours])]),
  ]);
  return <Editor key={version} {...props} close={() => setOpen(false)} />;
}

function Editor({ weeklyPlan, queue, games, close }: Props & { close: () => void }) {
  const [goal, setGoal] = useState('');
  const [loading, setLoading] = useState(false);
  const [preview, setPreview] = useState<StoredWeeklyPlan | null>(null);
  const [error, setError] = useState('');

  async function generate() {
    setLoading(true);
    setError('');
    try {
      const plan = await generateWeekDraft(goal.trim(), weeklyPlan.draft(), queue, games, weeklyPlan.today);
      if (plan) setPreview(plan);
      else setError('No open sessions. Check your hours and active queue.');
    } catch {
      setError('AI couldn’t draft a plan. Try again or use the regular planner.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="rounded-xl bg-black/20 p-3 space-y-2 text-xs text-white/75">
      <label className="block">
        What do you want to play this week?
        <input value={goal} disabled={loading} maxLength={300}
          onChange={e => { setGoal(e.target.value); setPreview(null); setError(''); }}
          placeholder="Finish a short game and keep Sunday relaxing"
          className="mt-1 w-full rounded-lg border border-white/10 bg-white/5 p-2 text-white" />
      </label>
      <p>AI picks games for open sessions. Played and checked sessions stay in place.</p>
      {error && <p role="alert" className="text-amber-200">{error}</p>}
      {preview && (
        <ul className="divide-y divide-white/10">
          {preview.entries.map(entry => (
            <li key={entry.date} className="flex gap-2 py-2">
              <span className="w-8 shrink-0">{entry.day}</span>
              <div className="flex-1 min-w-0 break-words">
                <strong className="text-white">{entry.gameName}</strong>
                <p>{entry.reason}</p>
              </div>
              <span className="text-emerald-300">{entry.plannedHours}h</span>
            </li>
          ))}
        </ul>
      )}
      <div className="flex items-center gap-3">
        {preview ? (
          <button type="button" className={action} onClick={() => { weeklyPlan.save(preview); close(); }}>Apply week</button>
        ) : (
          <button type="button" className={action} disabled={loading || !goal.trim()} onClick={generate}>
            {loading ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
            {loading ? 'Drafting…' : 'Generate preview'}
          </button>
        )}
        <button type="button" className="py-2 hover:text-white" onClick={close}>Cancel</button>
      </div>
    </div>
  );
}
