'use client';

import { useMemo, useState } from 'react';
import { format, parseISO, subDays } from 'date-fns';
import { Sparkles } from 'lucide-react';
import type { Game } from '../lib/types';
import { comparePeriods } from '../lib/period-insights';
import { formatCurrency, formatHours } from '../lib/format';

const metrics = {
  hours: ['Time logged', 'Dated sessions across the library.'],
  spent: ['Spent', 'Paid games purchased in this period.'],
  finished: ['Finished', 'Completed games with a finish date in this period.'],
  cost: ['Cost per hour', 'Spend divided by hours logged on these purchases from purchase through period end.'],
  unused: ['No play logged', 'Spend on games bought here with no play logged by period end.'],
  error: ['Length estimate error', 'Average absolute difference between saved estimates and total hours on games finished here. Lower is closer.'],
};
type Metric = keyof typeof metrics;
const value = (metric: Metric, n: number) => metric === 'hours' || metric === 'error' ? formatHours(n)
  : metric === 'finished' ? String(n) : formatCurrency(n, { cents: metric === 'cost' || !Number.isInteger(n) });
const key = (day: Date) => format(day, 'yyyy-MM-dd');
const dayLabel = (day: string) => format(parseISO(day), 'MMM d, yyyy');

export function PeriodInsights({ games, onOpenGame }: { games: Game[]; onOpenGame?: (id: string) => void }) {
  const today = key(new Date());
  const [start, setStart] = useState(() => key(subDays(parseISO(today), 29)));
  const [end, setEnd] = useState(today);
  const [metric, setMetric] = useState<Metric | null>(null);
  const result = useMemo(() => comparePeriods(games, start, end), [games, start, end]);
  const facts = result && JSON.stringify([result.current, result.previous].map(({ start, end, totals }) => ({ start, end, totals })));

  return (
    <section className="space-y-3 rounded-2xl border border-violet-400/20 bg-gradient-to-br from-violet-500/10 to-transparent p-3 sm:p-5 text-xs text-white/65">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h2 className="text-base font-semibold text-white">Period comparison</h2>
        <div className="flex gap-1">
          {[7, 30, 90].map(n => <button key={n} className="min-h-11 rounded-lg bg-white/5 px-3 aria-pressed:bg-violet-400/20 aria-pressed:text-violet-100"
            aria-pressed={end === today && start === key(subDays(parseISO(today), n - 1))}
            onClick={() => { setStart(key(subDays(parseISO(today), n - 1))); setEnd(today); }}>{n}d</button>)}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {([['From', start, setStart], ['Through', end, setEnd]] as const).map(([label, date, set]) =>
          <label key={label} className="min-w-0">{label}
            <input type="date" value={date} max={today} onChange={e => set(e.target.value)}
              className="block w-full min-w-0 mt-1 min-h-11 rounded-lg bg-black/25 text-white px-1.5 text-sm [color-scheme:dark]" />
          </label>)}
      </div>
      {!result || end > today ? <p role="alert">Choose a valid range ending today or earlier.</p> : <>
        <p>Compared with {dayLabel(result.previous.start)} – {dayLabel(result.previous.end)}</p>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {(Object.keys(metrics) as Metric[]).map(k => {
            const current = result.current.totals[k];
            const previous = result.previous.totals[k];
            const diff = current == null || previous == null ? null : current - previous;
            return (
              <button key={k} aria-expanded={metric === k} className="text-left rounded-xl p-3 bg-white/5 hover:bg-white/10 aria-expanded:ring-1 ring-violet-400"
                onClick={() => setMetric(metric === k ? null : k)}>
                <span>{metrics[k][0]}</span>
                <span className="block text-lg font-semibold text-white break-words">{current == null ? '—' : value(k, current)}</span>
                <span className="text-violet-200">{diff == null ? 'No comparison' : diff === 0 ? 'Unchanged' : (diff > 0 ? '+' : '−') + value(k, Math.abs(diff))}</span>
              </button>
            );
          })}
        </div>
        {metric ? <div className="space-y-2 rounded-xl bg-black/20 p-3">
          <p>{metrics[metric][1]}</p>
          {[result.current, result.previous].map((period, i) => (
            <div key={period.start}>
              <p className="font-medium text-white">{i ? 'Previous' : 'Selected'} · {period.evidence[metric].length} games</p>
              <div className="max-h-48 overflow-y-auto divide-y divide-white/5">
                {period.evidence[metric].map(r => (
                  <button key={r.id} disabled={!onOpenGame} onClick={() => onOpenGame?.(r.id)}
                    className="flex items-center gap-2 w-full text-left justify-between min-h-11 enabled:hover:text-violet-200">
                    <span className="min-w-0 break-words">{r.name}</span>
                    <span className="shrink-0 text-white/85">{metric === 'error' ? `${formatHours(r.expected!)} est. · ${formatHours(r.total)} actual` :
                      metric === 'finished' ? formatHours(r.total) : metric === 'hours' ? formatHours(r.hours) :
                      `${formatCurrency(r.spent)} · ${formatHours(r.purchaseHours)}`}</span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div> : <p>Tap a number to see the games behind it. A dash means there’s too little data.</p>}
        {facts && <Summary key={facts} facts={facts} />}
      </>}
    </section>
  );
}

function Summary({ facts }: { facts: string }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  async function generate() {
    setBusy(true);
    try {
      const { getAIModel } = await import('../lib/ai-client');
      const response = await getAIModel().generateContent(`Give a concise two-sentence plain-text gaming insight comparing the first period to the prior one, with one practical suggestion. Use only the supplied totals. Amounts are dollars. Cost is spending per hour logged on purchases within that period, unused is spend on purchases without logged play, error is mean absolute playtime estimate error in hours. Null means unavailable. Avoid claiming a trend from missing data. ${facts}`);
      const answer = response.response.text().trim();
      if (!answer) throw Error();
      setText(answer.slice(0, 600));
    } catch {
      setText('AI summary unavailable. Tap any number above to explore it.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div>
      <button onClick={generate} disabled={busy} className="inline-flex gap-2 items-center min-h-11 px-3 rounded-lg text-violet-200 bg-violet-400/10"><Sparkles size={14} />{busy ? 'Summarizing…' : 'AI summary · totals only'}</button>
      {text && <p role="status" className="mt-2 text-sm text-white/85">{text}</p>}
    </div>
  );
}
