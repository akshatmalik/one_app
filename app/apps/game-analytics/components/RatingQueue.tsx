'use client';

import { useEffect, useRef, useState } from 'react';
import { Gamepad2, Star, Undo2, X } from 'lucide-react';
import type { Game } from '../lib/types';
import { getTotalHours } from '../lib/calculations';
import { needsRatingReview, ratingSummary, ratingUpdate } from '../lib/ratings';
import { RatingPicker } from './RatingPicker';

export function RatingReminder({ summary, userId, onOpen }: {
  summary: ReturnType<typeof ratingSummary>;
  userId: string;
  onOpen: (games: Game[]) => void;
}) {
  const key = `ga-rating-snooze-${userId}`;
  const [until, setUntil] = useState(0);
  useEffect(() => {
    setUntil(Number(localStorage.getItem(key)) || 0);
  }, [key]);
  useEffect(() => {
    if (until <= Date.now()) return;
    const timer = setTimeout(() => setUntil(0), until - Date.now());
    return () => clearTimeout(timer);
  }, [until]);

  const { pending, review, unrated } = summary;
  if (!pending.length || until > Date.now()) return null;

  return (
    <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-amber-300/15 bg-amber-300/5 p-3">
      <Star size={18} className="text-amber-300" />
      <div className="flex-1 min-w-[10rem]">
        <h3 className="text-sm font-semibold text-white">Ratings pending · {pending.length}</h3>
        <p className="text-xs text-white/65">Completed games · {unrated} unrated · {review} with an 8 to review</p>
      </div>
      <div className="flex items-center gap-3 ml-auto">
        <button className="text-xs text-white/60 hover:text-white" onClick={() => {
          const next = Date.now() + 7 * 86400000;
          localStorage.setItem(key, String(next));
          setUntil(next);
        }}>Snooze 7 days</button>
        <button onClick={() => onOpen(pending)} className="rounded-lg bg-amber-300 px-3 py-2 text-xs font-bold text-zinc-950">
          Rate games
        </button>
      </div>
    </div>
  );
}

export type RatingSession = {
  games: Game[];
  mode: 'finished' | 'pending' | 'review';
  undo?: () => Promise<void>;
};

export function RatingQueue({ session, onClose, onSave }: {
  session: RatingSession;
  onClose: () => void;
  onSave: (updates: { id: string; changes: Partial<Game> }[]) => Promise<void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [index, setIndex] = useState(0);
  const [rating, setRating] = useState(session.games[0].rating);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [bulk, setBulk] = useState<0 | 8 | null>(null);
  const { games, mode, undo } = session;
  const game = games[index];
  const finished = mode === 'finished';
  const remaining = games.slice(index).filter(needsRatingReview);
  const review = needsRatingReview(game);

  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);

  function next() {
    if (index + 1 === games.length) return onClose();
    setRating(games[index + 1].rating);
    setIndex(index + 1);
    setError(false);
  }

  async function run(action: () => Promise<void>, done: () => void) {
    setBusy(true);
    setError(false);
    try {
      await action();
      done();
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  const action = !rating && game.rating ? 'Clear rating'
    : rating && rating === game.rating ? `Keep ${rating}` : 'Save rating';
  const skipLabel = finished ? (game.rating && !review ? 'Close' : 'Remind me later') : 'Skip';
  return (
    <dialog ref={dialog} aria-labelledby="rating-title"
      className="fixed inset-x-0 bottom-0 top-auto m-auto mb-0 max-h-[90dvh] w-full max-w-md rounded-t-3xl bg-[#16161f] p-5 text-white shadow-2xl backdrop:bg-black/70 backdrop:backdrop-blur-sm sm:top-0 sm:mb-auto sm:rounded-3xl"
      onCancel={e => { e.preventDefault(); if (!busy) onClose(); }}>
      <fieldset disabled={busy} className="min-w-0 space-y-4 disabled:opacity-60">
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-2 text-xs font-semibold text-amber-300">
            <Star size={15} /> {finished ? 'Game completed' : `${mode === 'review' ? 'Review old 8s' : 'Rate completed games'} · ${index + 1} of ${games.length}`}
          </span>
          <button aria-label="Close ratings" onClick={onClose} className="p-2 text-white/60 hover:text-white"><X size={18} /></button>
        </div>
        <div className="flex items-center gap-3">
          <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-purple-400/10">
            <Gamepad2 className="h-full w-full p-4 text-purple-300" />
            {game.thumbnail && (
              <img key={game.id} src={game.thumbnail} alt="" onError={event => { event.currentTarget.hidden = true; }}
                className="absolute inset-0 h-full w-full object-cover" />
            )}
          </div>
          <div className="min-w-0">
            <h2 id="rating-title" className="break-words text-lg font-semibold">{game.name}</h2>
            <p className="text-xs text-white/55">{getTotalHours(game)}h · {game.status}{game.endDate && ` · ${game.endDate}`}</p>
          </div>
        </div>
        {bulk !== null ? (
          <>
            <p className="text-sm">{bulk ? 'Confirm the 8' : 'Remove the 8 and mark as unrated'} for all {remaining.length} remaining games with an unconfirmed 8 in this queue?</p>
            <div className="flex justify-end gap-4 text-sm">
              <button onClick={() => setBulk(null)}>Cancel</button>
              <button className="rounded-lg bg-purple-600 px-4 py-2 font-semibold"
                onClick={() => run(() => onSave(remaining.map(g => ({ id: g.id, changes: ratingUpdate(bulk) }))), onClose)}>
                {bulk ? 'Confirm ratings' : 'Clear ratings'}
              </button>
            </div>
          </>
        ) : (
          <>
            {review && <p className="text-xs leading-relaxed text-amber-200">Your current score is 8. It may have been filled in automatically.</p>}
            <RatingPicker rating={rating} onChange={setRating} />
            <div className="flex items-center gap-3 text-sm">
              <button className="py-3 text-white/70 hover:text-white" onClick={next}>{skipLabel}</button>
              <button disabled={!rating && !game.rating}
                onClick={() => run(() => onSave([{ id: game.id, changes: ratingUpdate(rating) }]), next)}
                className="flex-1 rounded-xl bg-purple-600 py-3 font-semibold hover:bg-purple-500 disabled:opacity-40">
                {action}{index + 1 < games.length && ' & next'}
              </button>
            </div>
            {undo && <button onClick={() => run(undo, onClose)} className="mx-auto flex items-center gap-2 text-xs text-white/65"><Undo2 size={14} /> Undo completion</button>}
            {remaining.length > 1 && (
              <div className="flex justify-between gap-2 border-t border-white/10 pt-4 text-xs">
                <button className="text-purple-300" onClick={() => setBulk(8)}>Keep all {remaining.length} remaining 8s</button>
                <button className="text-white/60" onClick={() => setBulk(0)}>Clear remaining 8s</button>
              </div>
            )}
          </>
        )}
        {error && <p role="alert" className="text-sm text-rose-300">Couldn’t save changes. Please try again.</p>}
      </fieldset>
    </dialog>
  );
}
