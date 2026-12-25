'use client';

import { useMemo, useState } from 'react';
import { Pin, PinOff, SlidersHorizontal, X } from 'lucide-react';
import type { GameWithMetrics } from '../hooks/useAnalytics';
import { compileShelf, readPins } from '../lib/library-shelves';

function load(userId: string) {
  const key = `ga-library-shelves-v1:${userId}`;
  try {
    return { key, pins: readPins(localStorage.getItem(key)), active: '', error: false };
  } catch {
    return { key, pins: [] as string[], active: '', error: true };
  }
}

export function useLibraryShelves(userId: string, library: GameWithMetrics[], today: string) {
  const [state, setState] = useState(() => load(userId));
  const key = `ga-library-shelves-v1:${userId}`;
  if (state.key !== key) setState(load(userId));

  const { pins, active, error } = state;
  const games = useMemo(() => active ? library.filter(compileShelf(active, today).match) : library,
    [active, library, today]);
  function apply(query: string) {
    setState(prev => ({ ...prev, active: query.trim() }));
  }
  function togglePin(query: string) {
    const updated = pins.includes(query) ? pins.filter(pin => pin !== query) : [query, ...pins];
    try {
      localStorage.setItem(key, JSON.stringify(updated));
      setState({ ...state, pins: updated, error: false });
    } catch {
      setState({ ...state, error: true });
    }
  }
  return { key, active, pins, error, games, today, apply, clear: () => apply(''), togglePin };
}

type ShelvesProps = { shelves: ReturnType<typeof useLibraryShelves>; onApply: () => void };

export function LibraryShelves(props: ShelvesProps) {
  return <ShelfControls key={props.shelves.key} {...props} />;
}

const examples = ['Unplayed RPGs', 'Paused under 5 hours', 'Completed and unrated', 'Not played in 30 days'];

function ShelfControls({ shelves, onApply }: ShelvesProps) {
  const { active, pins, today } = shelves;
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(active);
  const query = draft.trim();
  const labels = compileShelf(query, today).labels;
  const pin = pins.includes(query);
  function select(value: string) {
    setDraft(value);
    shelves.apply(value);
    onApply();
    setOpen(false);
  }
  return (
    <section className="mb-3 min-w-0 space-y-2 text-xs" aria-label="Smart shelves">
      <div className="flex items-center gap-1.5 overflow-x-auto">
        <button aria-expanded={open} onClick={() => setOpen(!open)}
          className="flex min-h-10 shrink-0 items-center gap-1.5 rounded-lg bg-purple-400/10 px-3 font-medium text-purple-200 hover:bg-purple-400/20">
          <SlidersHorizontal size={13} /> Smart shelves
        </button>
        {active && (
          <button aria-label={`Clear shelf ${active}`} onClick={shelves.clear}
            className="flex min-h-10 max-w-[55%] shrink-0 items-center gap-1 rounded-lg bg-indigo-500/20 px-2 text-indigo-100">
            <span className="truncate">{active}</span> · {shelves.games.length} <X className="shrink-0" size={14} />
          </button>
        )}
        {pins.filter(saved => saved !== active).map(saved => (
          <button key={saved} onClick={() => select(saved)} title={saved}
            className="flex min-h-10 max-w-[70%] shrink-0 items-center gap-1 rounded-lg bg-white/5 px-2 text-white/70 hover:bg-white/10">
            <Pin size={12} className="shrink-0" /> <span className="truncate">{saved}</span>
          </button>
        ))}
      </div>
      {open && (
        <form onSubmit={event => { event.preventDefault(); if (labels.length) select(query); }}
          className="space-y-3 rounded-xl border border-white/10 bg-white/[0.025] p-3">
          <label className="block text-white/75">
            Describe a shelf
            <input value={draft} maxLength={160} onChange={event => setDraft(event.target.value)}
              placeholder="Unplayed RPGs under 10 hours" autoFocus
              className="mt-2 block min-h-10 w-full rounded-lg border border-white/10 bg-black/20 px-2 text-base text-white placeholder:text-white/35 sm:text-sm" />
          </label>
          <div className="flex flex-wrap gap-1.5">
            {examples.map(example => <button type="button" key={example} onClick={() => setDraft(example)}
              className="rounded-lg bg-white/5 px-2 py-2 text-white/65 hover:bg-white/10">{example}</button>)}
          </div>
          <p aria-live="polite" className="text-indigo-200">{labels.join(' · ') || 'Try a platform, genre, rating like 8+, or hours left.'}</p>
          <div className="flex flex-wrap gap-2">
            <button disabled={!labels.length} className="min-h-10 flex-1 rounded-lg bg-indigo-500 px-3 font-medium text-white disabled:opacity-40">Apply shelf</button>
            <button type="button" disabled={!labels.length} onClick={() => shelves.togglePin(query)}
              className="flex min-h-10 items-center gap-1.5 rounded-lg bg-white/10 px-3 text-white/80 disabled:opacity-40">
              {pin ? <PinOff size={14} /> : <Pin size={14} />} {pin ? 'Unpin' : 'Pin shelf'}
            </button>
          </div>
          <p className="text-white/55">Applying a shelf resets other filters. Pins are saved on this device.</p>
          {shelves.error && <p role="alert" className="text-amber-300">Device storage unavailable. You can still apply filters.</p>}
        </form>
      )}
    </section>
  );
}
