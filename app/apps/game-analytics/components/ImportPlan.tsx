'use client';

import { useRef, useState } from 'react';
import { extractPlan, reviewPlan, type Change, type Proposal } from '../lib/assistant-plan';
import { loadSaleWindows, saveSaleWindows } from '../lib/sale-windows';
import type { AgentExecutors } from '../lib/ai-actions';
import type { Game, PurchaseQueueEntry } from '../lib/types';

export interface PlanTools {
  userId: string | null;
  setOrder: (ids: string[]) => Promise<void>;
  setPace: (hours: number) => void;
  months: Record<string, number>;
  setMonth: (period: string, amount?: number) => void;
  updatePurchase: (id: string, fields: Partial<PurchaseQueueEntry>) => Promise<void>;
  available: boolean;
}

type Undo = () => void | Promise<void>;
type Props = {
  games: Game[]; purchases: PurchaseQueueEntry[]; today: string; pace: number;
  tools: PlanTools; executors: AgentExecutors; preferences: string;
  record: (line: string) => void;
};

async function apply(change: Change, props: Props): Promise<Undo | undefined> {
  const { tools, executors, games, pace } = props;
  switch (change.kind) {
    case 'pace':
      tools.setPace(change.hours);
      return () => tools.setPace(pace);
    case 'budget': {
      if (change.period.length === 4) {
        await executors.setBudget(Number(change.period), change.amount);
        return;
      }
      const previous = tools.months[change.period];
      tools.setMonth(change.period, change.amount);
      return () => tools.setMonth(change.period, previous);
    }
    case 'unqueue':
      await executors.removeFromQueue(change.id);
      return;
    case 'queue':
      await tools.setOrder(change.ids);
      return;
    case 'sale': {
      const old = loadSaleWindows(tools.userId);
      const updated = old.filter(w => w.name.toLowerCase() !== change.window.name.toLowerCase() || w.start.slice(0,4) !== change.window.start.slice(0,4));
      saveSaleWindows(tools.userId, [...updated, change.window]);
      return () => saveSaleWindows(tools.userId, old);
    }
    case 'game': {
      const game = games.find(g => g.id === change.id);
      if (!game) throw Error('Game missing');
      await executors.updateGame(game.id, change.fields);
      return;
    }
    case 'wishlist':
      await executors.addGame({name: change.name, price:0, hours:0, rating:0, status:'Wishlist'});
      return;
    case 'purchase':
      if (!tools.available) throw Error('Wait for Buy Queue to load');
      if (change.entryId) await tools.updatePurchase(change.entryId, change.fields);
      else await executors.addPurchaseEntry({
        gameName:change.name, gameId:change.gameId, priority:props.purchases.length+1,
        isDayOneBuy:false, purchased:false, addedAt:new Date().toISOString(), ...change.fields,
      });
  }
}

const btn = 'min-h-11 rounded-xl px-3 text-sm font-medium bg-violet-400/15 text-violet-100 disabled:opacity-40';
export function ImportPlan(props: Props) {
  const { games, purchases, today, record, preferences } = props;
  const [text, setText] = useState('');
  const [proposal, setProposal] = useState<Proposal[]>([]);
  const [questions, setQuestions] = useState<string[]>([]);
  const [skip, setSkip] = useState<number[]>([]);
  const [busy,setBusy] = useState(false);
  const [report,setReport] = useState<string[]>([]);
  const [undo,setUndo] = useState<Undo[]>([]);
  const version = JSON.stringify([today,props.pace,props.tools.months,games.map(g=>[g.id,g.updatedAt]),purchases.map(p=>[p.id,p.updatedAt])]);
  const [source,setSource] = useState('');
  const latest = useRef(version);
  latest.current = version;
  async function preview() {
    setBusy(true);
    setReport([]);
    setProposal([]);
    setQuestions([]);
    setSkip([]);
    setUndo([]);
    try {
      const result = reviewPlan(await extractPlan(text,today,preferences),games,purchases,today);
      setProposal(result.proposals);
      setQuestions(result.questions);
      setSource(version);
      if (!result.proposals.length) setReport(['No changes ready. Edit the conversation or try a direct instruction.']);
    } catch {
      setReport(['Couldn’t read this plan. Nothing changed. Try a shorter excerpt or retry.']);
    } finally { setBusy(false); }
  }
  const selected = proposal.filter((_,i) => !skip.includes(i));
  async function commit() {
    if (busy || latest.current !== source) return;
    setBusy(true);
    const results: string[] = [];
    const reversals: Undo[] = [];
    for (const item of selected) {
      try {
        const reverse = await apply(item.change, props);
        if (reverse) reversals.unshift(reverse);
        results.push('Saved · ' + item.title);
      } catch (error) {
        results.push('Failed · ' + item.title + ' · ' + (error as Error).message);
      }
    }
    record(results.join('\n'));
    setReport(results);
    setUndo(reversals);
    setProposal([]);
    if (!results.some(line => line.startsWith('Failed'))) setText('');
    setBusy(false);
  }
  async function revert() {
    setBusy(true);
    try {
      for (const reverse of undo) await reverse();
      record('Undid local planning changes');
      setReport(previous => [...previous,'Undid local pace, monthly limit or sale edits. Library and purchase changes remain saved.']);
      setUndo([]);
    } catch { setReport(previous => [...previous,'Could not undo every local change.']); }
    finally {setBusy(false);}
  }
  const stale = source !== version;
  return <section className="space-y-3 py-2 text-sm">
    <h3 className="text-base font-semibold">Paste a chat or plan</h3>
    <p className="text-xs leading-relaxed text-white/65">Paste decisions about your queue, budgets or playtime, including actual finish dates. To track an offer for a game in Buy Queue, include the current store price and expiry date. Review sends this text and your saved preferences to AI. Remove sensitive details first.</p>
    <textarea aria-label="Conversation or instructions" value={text} disabled={busy} rows={proposal.length ? 3 : 7}
      placeholder="Wait for 40% off Ocean Trail. Set a $60 budget for February 2027. Put Night Ferry first."
      onChange={e=>{setText(e.target.value); setProposal([]); setQuestions([]); setReport([]);}}
      className="w-full rounded-xl border border-white/10 bg-white/5 p-3 text-base" />
    <div className="flex justify-between gap-2">
      <button className={btn} disabled={busy || !text.trim()} onClick={preview}>{busy ? 'Working…' : 'Review plan'}</button>
      <button className="px-3 text-xs text-white/60" disabled={busy} onClick={()=>{setText('');setProposal([]);setQuestions([]);setReport([]);}}>Clear text</button>
    </div>
    {questions.map((q,i)=><p key={i} className="break-words text-amber-200">Check · {q}</p>)}
    {!!proposal.length && <>
      <p className="text-xs text-white/60">Edit the text to revise. Monthly limits, sale dates and pace are saved on this device. Purchases update planning records only.</p>
      {proposal.length > 1 && <div className="flex items-center justify-between gap-2 text-xs">
        <span role="status">{selected.length} of {proposal.length} selected</span>
        <button type="button" disabled={busy} className="min-h-11 px-2 font-medium text-violet-200"
          onClick={() => setSkip(selected.length ? proposal.map((_, i) => i) : [])}>
          {selected.length ? 'Deselect all' : 'Select all'}
        </button>
      </div>}
      {proposal.map(({title},i)=><label key={i} className="flex min-h-11 items-center gap-3 rounded-xl bg-white/5 p-3 has-[:checked]:bg-violet-400/10">
        <input type="checkbox" disabled={busy} className="size-5 shrink-0 accent-violet-400" checked={!skip.includes(i)}
          onChange={()=>setSkip(prev=>prev.includes(i)?prev.filter(n=>n!==i):[...prev,i])} />
        <span className="min-w-0 break-words">{title}</span>
      </label>)}
      {stale && !busy && <p role="status">Records changed. Review the plan again.</p>}
      <button className={btn+' w-full'} onClick={commit} disabled={busy || stale || !selected.length}>Apply {selected.length} selected</button>
    </>}
    <div role="status">{report.map((line,i)=><p key={i} className="py-1 break-words">{line}</p>)}</div>
    {!!undo.length && <button disabled={busy} className={btn} onClick={revert}>Undo local planning edits</button>}
  </section>;
}
