'use client';

import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { ChevronRight, Crown, Rewind, X } from 'lucide-react';
import { getYearInReviewFullData } from '../lib/calculations';
import type { Game, GameRanking } from '../lib/types';
import {
  awardChanges, championsAward, count, honorary, categories, contenders, dilemmas, emptyDraft, GOTY, intermission, matchup,
  podium, results, seasonWins, tags, wrapped, type Draft, type Entry, type Prediction,
} from '../lib/rewind';
import { predict } from '../lib/rewind-host';
import { RewindHost } from './RewindHost';
import { RewindWrapped } from './RewindWrapped';
import './rewind.css';

export const RewindContext = createContext<{
  userId: string;
  rankings: GameRanking[];
  story?: (year: number, onClose: () => void, onAwards: () => void) => React.ReactNode;
  save: (changes: ReturnType<typeof awardChanges>) => Promise<void>;
  onAward: (id: string, period: 'year') => void;
} | null>(null);

type Screen = 'story' | 'home' | 'memories' | 'awards' | 'nominate' | 'vote' | 'reveal' | 'break' | 'closing' | 'hall' | 'wrapped' | 'archive';
type Props = { games: Game[]; initialYear?: number; onClose: () => void };

function Cover({ game, big = false }: { game: Game; big?: boolean }) {
  const size = big ? 'w-32 h-40 rounded-2xl shadow-xl' : 'w-12 h-14 rounded-lg';
  return <div className={'rw-cover relative grid place-items-center shrink-0 overflow-hidden ' + size}>
    <span className="text-xl font-serif">{game.name.slice(0,1)}</span>
    {game.thumbnail && <img alt="" className="absolute inset-0 object-cover w-full h-full" src={game.thumbnail}
      onError={e => { e.currentTarget.hidden = true; }} />}
  </div>;
}

function Nominee({ entry, year, draft }: { entry: Entry; year: number; draft: Draft }) {
  const wins = seasonWins(entry.game, year);
  return <>
    <Cover game={entry.game} />
    <div className="min-w-0">
      <p className="font-semibold">{entry.game.name}</p>
      <p className="text-white/60 text-xs mt-1">{entry.hours.toFixed(1)}h · {count(entry.sessions, 'session')}
        {!!entry.game.rating && ' · ' + entry.game.rating + '/10'}
        {!!wins.length && ' · ' + wins.length + ' prior wins'}</p>
      <p className="text-xs text-violet-200">{draft.memories[entry.game.id]?.tags.join(' · ')}</p>
    </div>
  </>;
}

function storageKey(uid: string, year: number) {
  return 'ga-rewind-v1:' + uid + ':' + year;
}

export function GameRewind({ games, initialYear, onClose }: Props) {
  const context = useContext(RewindContext)!;
  const modal = useRef<HTMLDialogElement>(null);
  const years = useMemo(() => {
    const found = new Set([new Date().getFullYear()]);
    for (const game of games) {
      for (const log of game.playLogs || []) if (/^\d{4}-/.test(log.date)) found.add(+log.date.slice(0,4));
      for (const a of game.awards || []) if (a.periodType === 'year') found.add(+a.periodKey);
    }
    try {
      const prefix = storageKey(context.userId, 0).slice(0,-1);
      for (const key of Object.keys(localStorage)) if (key.startsWith(prefix) && /^\d{4}$/.test(key.slice(prefix.length))) found.add(+key.slice(prefix.length));
    } catch { /* draft warning below */ }
    return [...found].sort((a,b) => b-a);
  }, [games, context.userId]);
  const [year, setYear] = useState(initialYear ?? years.find(y => games.some(g => g.playLogs?.some(l => l.date.startsWith(y + '-')))) ?? years[0]);
  useEffect(() => {
    const dialog = modal.current!;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialog.showModal();
    return () => { dialog.close(); document.body.style.overflow = previous; };
  }, []);
  return <dialog className="rewind" aria-label="Game Rewind" ref={modal} onCancel={e => { e.preventDefault(); }}>
    <Season key={storageKey(context.userId, year)} games={games} year={year} years={years} setYear={setYear}
      onClose={onClose} startAwards={year === initialYear} />
  </dialog>;
}

function Season({ games, year, years, setYear, onClose, startAwards }: Props & {
  year: number; years: number[]; setYear: (y: number) => void; startAwards: boolean;
}) {
  const { userId, rankings, save, onAward, story } = useContext(RewindContext)!;
  const key = storageKey(userId, year);
  const data = useMemo(() => getYearInReviewFullData(games, year), [games, year]);
  const cats = useMemo(() => categories(data), [data]);
  const entries = data.gamesPlayed;
  const byId = new Map(entries.map(e => [e.game.id,e]));
  const winners: Record<string,Game> = {};
  const champions: Record<string,Game> = {};
  for (const g of games) for (const a of g.awards || []) {
    if (a.periodType !== 'year') continue;
    if (a.category === GOTY) champions[a.periodKey] = g;
    if (a.periodKey === String(year)) winners[a.category] = g;
  }
  const [draft, setDraft] = useState<Draft>(() => {
    try { return { ...emptyDraft(), ...JSON.parse(localStorage.getItem(key) || '{}') }; }
    catch { return emptyDraft(); }
  });
  const [storageError, setStorageError] = useState(false);
  const [screen, setScreen] = useState<Screen>(startAwards && entries.length ? 'awards' : 'home');
  const [index, setIndex] = useState(0);
  const [memoryIndex, setMemoryIndex] = useState(0);
  const [selection, setSelection] = useState<string[]>([]);
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [gemini, setGemini] = useState(false);
  const top = useRef<HTMLDivElement>(null);
  const patch = (changes: Partial<Draft>) => setDraft(prev => ({ ...prev, ...changes }));
  useEffect(() => {
    try { localStorage.setItem(key, JSON.stringify(draft)); setStorageError(false); }
    catch { setStorageError(true); }
  }, [draft, key]);
  useEffect(() => {
    top.current?.closest('dialog')?.scrollTo(0,0);
  }, [screen, index, year]);
  useEffect(() => {
    if (screen === 'story') return;
    const keydown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); if (!busy) onClose(); }
      e.stopPropagation();
    };
    window.addEventListener('keydown', keydown, true);
    return () => window.removeEventListener('keydown', keydown, true);
  }, [busy, onClose, screen]);

  const cat = cats[index];
  const final = cat.id === GOTY;
  const round = draft.round?.category === cat.id ? draft.round : undefined;
  const ballot = draft.ballots[cat.id];
  const winner = winners[cat.id];
  const current = entries[memoryIndex]?.game;
  const memory = draft.memories[current?.id] || { tags: [], note: '' };
  const tagged = entries.filter(e => draft.memories[e.game.id]?.tags.length || draft.memories[e.game.id]?.note).length;
  const active = Object.fromEntries(Object.entries(draft.ballots).filter(([id,b]) => winners[id]?.id === b.winner));
  const recap = results(active);
  const ranked = useMemo(() => contenders(data, cat, draft.memories, rankings), [data, cat, draft.memories, rankings]);
  const championship = Array.from({ length: 5 }, (_, i) => champions[year - i]);
  const decorated = games.map(game => ({ game, wins: game.awards?.filter(a => a.periodType === 'year').length || 0 }))
    .sort((a,b) => b.wins - a.wins)[0];
  const maxNominees = final ? Math.max(5, ranked.filter(g => seasonWins(g.game, year).some(a => a.periodType === 'quarter')).length) : 5;
  const completed = cats.filter(c => winners[c.id]).length;
  const pause = intermission(data, index);
  const pair = final && round ? matchup(round.ids, round.votes) : [];
  const names = (id: string) => byId.get(id)?.game.name || 'Archived game';
  const nominees = (ids: string[]) => ids.flatMap(id => byId.get(id) || []);
  const firstOpen = cats.findIndex(c => !winners[c.id] && !draft.skipped.includes(c.id));

  function open(i: number) {
    if (i < 0 || i >= cats.length) { setScreen('closing'); return; }
    setIndex(i);
    setQuery('');
    setError('');
    const pending = draft.round;
    if (pending?.category === cats[i].id && pending.ids.every(id => byId.has(id))) {
      setScreen('vote');
      return;
    }
    const previous = draft.ballots[cats[i].id];
    const order = contenders(data, cats[i], draft.memories, rankings);
    const qualified = order.filter(e => seasonWins(e.game, year).some(a => a.periodType === 'quarter'));
    const count = cats[i].id === GOTY ? Math.max(5, qualified.length) : 4;
    const defaults = previous?.ids.filter(id => byId.has(id)) || [];
    setSelection(defaults.length ? defaults : order.slice(0,count).map(e => e.game.id));
    setScreen('nominate');
  }

  function next() {
    const remaining = cats.findIndex((c,i) => i > index && !winners[c.id] && !draft.skipped.includes(c.id));
    open(remaining);
  }

  async function seal() {
    const list = nominees(selection);
    if (!list.length || busy) return;
    if (draft.round && draft.round.category !== cat.id && !window.confirm('This will replace the other unfinished vote. Continue?')) return;
    const pick = ranked.find(e => selection.includes(e.game.id))!;
    let prediction: Prediction = { id: pick.game.id, source: 'Stats',
      reason: 'Top match in the nomination ranking · ' + pick.hours.toFixed(1) + 'h across ' + count(pick.sessions,'session') + '.' };
    setBusy(true);
    if (gemini) {
      try { prediction = await predict(year, cat, list, draft.memories); }
      catch { /* keep the clearly labelled local pick */ }
    }
    patch({ round: { category: cat.id, ids: selection, prediction, votes: [] } });
    setBusy(false);
    setScreen('vote');
  }

  async function recognize(category: typeof honorary, game: Game) {
    if (busy || winners[category.id]?.id === game.id) return;
    setError('');
    setBusy(true);
    try { await save(awardChanges(games, year, category, game.id)); }
    catch { setError('Could not save your pick. Please retry.'); }
    finally { setBusy(false); }
  }

  async function choose(id: string) {
    if (!round || busy || !byId.has(id)) return;
    setBusy(true);
    setError('');
    try {
      if (winner?.id !== id) {
        await save(awardChanges(games, year, cat, id));
        if (!winner) onAward(id, 'year');
      }
      const result = { winner: id, ids: round.ids, prediction: round.prediction,
        places: final ? podium(round.ids, round.votes, id) : undefined };
      patch({ round: undefined, ballots: { ...draft.ballots, [cat.id]: result },
        skipped: draft.skipped.filter(c => c !== cat.id), ...(final && winner?.id !== id ? { letter: '' } : {}) });
      setScreen('reveal');
    } catch { setError('Could not save your pick. Please retry.'); }
    finally { setBusy(false); }
  }

  const action = (label: string, detail: string, go: () => void) =>
    <button className="rw-panel w-full flex items-center justify-between text-left gap-3" onClick={go}>
      <span><strong className="text-lg">{label}</strong><span className="block text-sm text-white/60 mt-1">{detail}</span></span>
      <ChevronRight className="text-amber-200 shrink-0" size={18} />
    </button>;
  const title = (kicker: string, heading: string, detail?: string) =>
    <div className="space-y-3 py-3"><div className="rw-caption">{kicker}</div><h2 className="rw-title">{heading}</h2>
      {detail && <p className="text-white/70">{detail}</p>}</div>;
  const letter = <label className="block space-y-2 text-sm">
    <span className="rw-caption">Private letter to the winner</span>
    <textarea className="rw-field w-full" maxLength={2000} rows={4} value={draft.letter} onChange={e => patch({letter: e.target.value})}
      placeholder="What made this special? What should your future self remember?" />
  </label>;
  const host = (list: Entry[], topic: string, suggestion: string) =>
    <RewindHost key={topic} year={year} entries={list} memories={draft.memories} topic={topic} suggestion={suggestion} />;
  if (screen === 'story' && story) return story(year, () => setScreen('home'), () => setScreen('awards'));
  const main = screen === 'home';
  return <div ref={top} className="max-w-xl mx-auto px-4 pb-16">
    <div className="flex items-center justify-between py-5 gap-3">
      <button className="flex items-center gap-2 font-semibold" disabled={busy} onClick={() => setScreen('home')}>
        <Rewind size={18} className="text-amber-200" /> Game Rewind
      </button>
      <select aria-label="Year" value={year} disabled={busy} onChange={e => setYear(+e.target.value)} className="rw-field ml-auto text-sm">
        {years.map(y => <option key={y}>{y}</option>)}
      </select>
      <button aria-label="Close Game Rewind" className="p-2" disabled={busy} onClick={onClose}><X size={20}/></button>
    </div>
    {error && <p role="alert">{error}</p>}
    {storageError && <p role="alert">Device storage unavailable. Local notes and ceremony progress may be lost.</p>}
    {!main && <button disabled={busy} className="text-sm text-violet-200 mb-3" onClick={() => {
      setError('');
      setScreen(['nominate','vote','break','reveal','closing'].includes(screen) ? 'awards' : 'home');
    }}>← {['nominate','vote','break','reveal','closing'].includes(screen) ? 'Awards Night' : 'Rewind'}</button>}
    <motion.div key={screen + index} initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} className="space-y-4">
    {main && <>
      {title('The ' + year + ' edition', 'Your year in games', entries.length ? count(data.daysActive, 'day') + ' played · ' + count(data.totalSessions, 'session') : 'No play logs this year. Try a different year or log a session.')}
      {!!entries.length && <>
        <div className="rw-panel">
          <div className="flex gap-4 items-center">
            <Cover game={entries[0].game} />
            <div><p className="rw-caption">Most played · {entries[0].hours.toFixed(1)}h</p>
              <p className="text-xl font-bold">{entries[0].game.name}</p></div>
          </div>
          <div className="flex gap-1.5 items-end h-24 my-4" aria-label="Monthly hours">
            {data.monthBreakdown.map(m => <div key={m.monthKey} className="flex-1 text-center text-xs text-white/60" title={m.monthLabel + ' · ' + m.hours.toFixed(1) + 'h'}>
              <div className="rounded-t bg-gradient-to-t from-violet-600 to-amber-200 mb-1" style={{height: 2 + 68*m.hours/(data.peakMonth?.hours || 1)}} />
              {m.monthLabel[0]}</div>)}
          </div>
          <p className="text-sm text-white/70">{count(entries.length, 'game')} · {data.totalHours.toFixed(1)}h · {data.completedGames.length} finished {data.peakMonth && '· Peak in ' + data.peakMonth.monthLabel}</p>
        </div>
        {story && <button className="rw-chip w-full" onClick={() => setScreen('story')}>▶　Play the full year recap</button>}
        {action('01　Tag memories', tagged + ' of ' + entries.length + ' games · Shape your nominations', () => setScreen('memories'))}
        {action('02　Awards Night', completed + ' of ' + cats.length + ' awarded · ' + (winners[GOTY]?.name || 'Your votes decide'), () => setScreen('awards'))}
        {action('03　Create Wrapped', 'Preview and share your story cards', () => setScreen('wrapped'))}
      </>}
      {!!draft.archive?.length && action('Replay saved Wrapped', 'Frozen on this device', () => setScreen('archive'))}
      {action('Hall of Fame', 'Your champions through the years', () => setScreen('hall'))}
      <p className="text-white/55 text-xs">Winners save to your game library. Tags, letters, predictions and Wrapped snapshots save on this device for this profile.</p>
    </>}
    {screen === 'memories' && current && <>
      {title('Memory lane · ' + (memoryIndex+1) + ' / ' + entries.length, current.name)}
      <select className="rw-field w-full" aria-label="Choose a game" value={memoryIndex} onChange={e => setMemoryIndex(+e.target.value)}>
        {entries.map((e,i) => <option key={e.game.id} value={i}>{e.game.name}</option>)}
      </select>
      <div className="flex gap-4 items-center"><Cover game={current} big />
        <div><p>{entries[memoryIndex].hours.toFixed(1)} hours</p><p>{count(entries[memoryIndex].sessions, 'session')}</p>
          <p className="text-white/60 text-sm line-clamp-4">{current.playLogs?.find(l => l.date.startsWith(year + '-') && l.notes)?.notes}</p></div></div>
      <div className="flex flex-wrap gap-2">{tags.map(tag => <button className="rw-chip" key={tag} aria-pressed={memory.tags.includes(tag)}
        onClick={() => patch({ memories: { ...draft.memories, [current.id]: { ...memory,
          tags: memory.tags.includes(tag) ? memory.tags.filter(t => t !== tag) : [...memory.tags,tag] } } })}>{tag}</button>)}</div>
      <textarea className="rw-field w-full" value={memory.note} placeholder="A moment you want to remember…" maxLength={800}
        onChange={e => patch({ memories: { ...draft.memories, [current.id]: { ...memory, note:e.target.value } } })} />
      <div className="flex gap-2 justify-between"><button className="rw-chip" onClick={() => setScreen('awards')}>Awards Night</button>
        {memoryIndex + 1 < entries.length && <button className="rw-btn" onClick={() => setMemoryIndex(memoryIndex+1)}>Next game →</button>}</div>
    </>}
    {screen === 'awards' && <>
      {title(year + ' · ' + completed + '/' + cats.length + ' awarded', 'Awards Night', 'Eight awards, one wild card and your Game of the Year. Skip any category or revisit a decision.')}
      {host(entries.slice(0,10), 'Opening night', 'Open the show with a playful monologue about my top games.')}
      <button className="rw-btn w-full" onClick={() => open(draft.round ? cats.findIndex(c => c.id === draft.round?.category) : firstOpen)}>
        {draft.round ? 'Resume sealed vote' : firstOpen < 0 ? 'See results' : completed ? 'Continue ceremony' : 'Start ceremony'}</button>
      <div className="divide-y divide-white/10">{cats.map((c,i) => <button key={c.id} onClick={() => open(i)} className="flex items-center gap-3 w-full py-3 text-left">
        <span className="text-2xl">{c.icon}</span>
        <span className="flex-1">{c.label}<span className="block text-white/55 text-xs">{winners[c.id]?.name || (draft.skipped.includes(c.id) ? 'Skipped' : c.prompt)}</span></span>
        <ChevronRight size={16} /></button>)}</div>
      <button className="rw-chip" onClick={() => setScreen('closing')}>See results</button>
    </>}
    {screen === 'nominate' && <>
      {title(final ? 'Grand finale' : 'Award ' + (index + 1) + ' / ' + cats.length, cat.icon + ' ' + cat.label, cat.prompt)}
      {winner && <p>Current winner · {winner.name}</p>}
      <p className="text-sm text-white/60">Tap to edit the shortlist. {final && 'Quarterly winners qualify automatically. Choose up to five, or keep all qualifiers.'}</p>
      <div className="space-y-2">
        {nominees(selection).map(e => <button key={e.game.id} aria-pressed="true" disabled={busy}
          className="rw-panel flex w-full items-center gap-3 text-left" onClick={() => setSelection(selection.filter(id => id !== e.game.id))}>
          <Nominee entry={e} year={year} draft={draft}/><span className="ml-auto">−</span></button>)}
      </div>
      <details><summary className="cursor-pointer text-violet-200">Add a nominee · {entries.length} eligible</summary>
        <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Find a game…" className="rw-field my-2 w-full"/>
        <div className="max-h-52 overflow-y-auto">{ranked.filter(e => !selection.includes(e.game.id) && e.game.name.toLowerCase().includes(query.toLowerCase())).map(e =>
          <button key={e.game.id} disabled={busy || selection.length >= maxNominees}
            onClick={() => setSelection([...selection,e.game.id])} className="w-full flex gap-3 py-2 text-left">
            <Nominee entry={e} year={year} draft={draft}/><span className="ml-auto">+</span></button>)}</div>
        <p className="text-xs text-white/60">Remove a nominee if the shortlist is full.</p>
      </details>
      <label className="rw-panel flex gap-3 items-start"><input type="checkbox" className="mt-1" checked={gemini} disabled={busy} onChange={e => setGemini(e.target.checked)} />
        <span>Invite Gemini to predict this ceremony<span className="block text-xs text-white/60 mt-1">Sends shortlisted game names, ratings, stats, genres and tags. Falls back to a local stats pick.</span></span>
      </label>
      <div className="flex justify-between gap-2">
        <button disabled={busy} className="rw-chip" onClick={() => { patch({ skipped: [...draft.skipped,cat.id] }); next(); }}>Skip</button>
        <button disabled={busy || !selection.length} className="rw-btn" onClick={seal}>{busy ? 'Sealing…' : 'Seal predictions'}</button>
      </div>
    </>}
    {screen === 'vote' && round && <>
      {title(round.prediction.source + ' pick sealed', pair.length ? 'The dilemmas' : cat.label,
        pair.length ? dilemmas[round.votes.length] : cat.prompt)}
      {pair.length > 0 && <p className="text-sm text-white/60">Question {round.votes.length + 1} of {dilemmas.length}. These votes suggest a podium. You crown the winner.</p>}
      {!pair.length && final && round.votes.length > 0 && <div className="rw-panel">
        <p className="rw-caption">Suggested podium · ties use shortlist order</p>
        {podium(round.ids, round.votes).map((id,i) => <p key={id}>{i+1}. {names(id)}</p>)}</div>}
      {nominees(pair.length ? pair : round.ids).map(e => <button key={e.game.id} disabled={busy}
        className="rw-panel flex items-center gap-3 w-full text-left" onClick={() => pair.length ?
          patch({ round: { ...round, votes: [...round.votes,e.game.id] } }) : choose(e.game.id)}>
        <Nominee entry={e} year={year} draft={draft} />
        <span className="text-amber-200 ml-auto text-sm">{pair.length ? 'Pick' : final ? 'Crown' : 'Award'}</span>
      </button>)}
      {cat.id === 'moment' && nominees(round.ids).map(({game}) => draft.memories[game.id]?.note &&
        <blockquote key={game.id} className="text-sm text-white/70">{game.name} · {draft.memories[game.id].note}</blockquote>)}
      {!pair.length && host(nominees(round.ids), cat.label, final ? 'Give each finalist a short tribute.' : 'Make the case for each nominee.')}

      <button className="rw-chip" disabled={busy} onClick={() => { patch({round: undefined}); setSelection(round.ids); setScreen('nominate'); }}>Edit shortlist</button>
    </>}
    {screen === 'reveal' && winner && ballot && <>
      <div className="text-center space-y-4 py-5">
        <div className="rw-caption">{cat.label}　/　{year}</div>
        {ballot.places?.slice(1).reverse().map((id,i,arr) => <motion.p key={id} initial={{opacity:0}} animate={{opacity:1}} transition={{delay:i*.35}}>
          {arr.length-i === 2 ? '🥉' : '🥈'} {names(id)}</motion.p>)}
        <motion.div className="flex flex-col items-center gap-3" initial={{opacity:0,scale:.85}} animate={{opacity:1,scale:1}} transition={{delay: final ? 0.85 : 0.1}}>
          <Crown className="text-amber-200" size={36}/><Cover game={winner} big/><h2 className="rw-title">{winner.name}</h2>
        </motion.div>
      </div>
      <div className="rw-panel">
        <p className="rw-caption">{ballot.prediction.source} · {ballot.prediction.id === winner.id ? 'You agreed' : 'Split decision'}</p>
        <p className="font-bold my-2">{names(ballot.prediction.id)}</p><p className="text-white/70 text-sm">{ballot.prediction.reason}</p>
      </div>
      {final && letter}
      {host(nominees(ballot.ids), cat.label + ' winner: ' + winner.name, 'Give the winner a toast. Was this an upset?')}
      <button className="rw-btn w-full" onClick={() => pause ? setScreen('break') : next()}>{final ? 'Closing credits' : 'Continue →'}</button>
    </>}
    {screen === 'break' && pause && <>
      {title('Intermission　/　' + pause[0], pause[1], pause[2])}
      <button className="rw-btn" onClick={next}>Back to the show →</button>
    </>}
    {screen === 'closing' && <>
      {title('Closing credits', 'That’s a wrap', completed + ' winners · ' + year)}
      {!!recap.total && <p className="rw-panel">Your picks matched {recap.matches} of {recap.total} sealed predictions.
        <span className="block text-white/60 text-sm">{Object.values(active).filter(b => b.prediction.source === 'Gemini').length} from Gemini · the rest from stats</span></p>}
      {[...cats, honorary].map(c => winners[c.id] && <div key={c.id} className="flex gap-3 items-center">
        <Cover game={winners[c.id]}/><div><div className="rw-caption">{c.label}</div>{winners[c.id].name}</div></div>)}
      {!!recap.snubs.length && <div className="rw-panel"><p className="rw-caption mb-2">Biggest snubs · no wins</p>
        {recap.snubs.slice(0,3).map(([id,count]) => <p key={id}>{names(id)} · {count} {count===1?'nomination':'nominations'}</p>)}</div>}
      {!!recap.snubs.length && <div className="rw-panel space-y-3">
        <p className="rw-caption">Honorary Award</p>
        <p className="text-sm">Give one overlooked nominee a trophy.</p>
        {recap.snubs.map(([id]) => byId.has(id) && <button key={id} className="rw-chip mr-2" disabled={busy}
          aria-pressed={winners.honorary?.id === id} onClick={() => recognize(honorary, byId.get(id)!.game)}>{names(id)}</button>)}
      </div>}
      {winners[GOTY] && letter}
      {!!recap.total && <details className="rw-panel space-y-3">
        <summary className="cursor-pointer text-violet-200">Review sealed predictions</summary>
        {cats.filter(c => active[c.id]).map(c => {
          const p = active[c.id].prediction;
          return <div key={c.id} className="text-sm">
            <div className="rw-caption">{c.label}</div>
            <p>{p.source} picked {names(p.id)} · {p.id === active[c.id].winner ? 'Matched' : 'Split decision'}</p>
            <p className="text-white/60">{p.reason}</p>
          </div>;
        })}
      </details>}
      <button className="rw-btn w-full" onClick={() => setScreen('wrapped')}>Create Wrapped</button>
      {action('Hall of Fame', 'Meet the champions', () => setScreen('hall'))}
    </>}
    {screen === 'hall' && <>
      {title('Across the years', 'Hall of Fame', 'Your personal Game of the Year winners')}
      {!!decorated?.wins && <div className="rw-panel"><p className="rw-caption">Most decorated</p>{decorated.game.name} · {count(decorated.wins, 'annual win')}</div>}
      {championship.every(Boolean) && <div className="rw-panel space-y-2">
        <p className="rw-caption">Champion of Champions　/　{year-4}–{year}</p>
        <p className="text-sm">Five years of winners. Give one the crown.</p>
        {Array.from(new Set(championship)).map(g => <button className="rw-chip mr-2" key={g.id} disabled={busy}
          aria-pressed={winners.champions?.id === g.id} onClick={() => recognize(championsAward, g)}>{g.name}</button>)}
      </div>}
      {!Object.keys(champions).length && <p>Crown a winner to start your collection.</p>}
      {Object.keys(champions).sort().reverse().map(y => <button className="rw-panel flex items-center gap-4 text-left w-full" key={y}
        onClick={() => {setYear(+y);setScreen('closing');}}>
        <Cover game={champions[y]}/><div><p className="rw-caption">{y} · Game of the Year</p>{champions[y].name}</div>
        <Crown className="text-amber-200 ml-auto" /></button>)}
      {winners[GOTY] && letter}
    </>}
    {(screen === 'wrapped' || screen === 'archive') && <RewindWrapped year={year} draft={draft} patch={patch}
      slides={screen === 'archive' && draft.archive ? draft.archive : wrapped(data,winners,draft)} archived={screen === 'archive'}/>}
    </motion.div>
  </div>;
}
