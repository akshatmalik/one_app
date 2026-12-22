'use client';

import { useEffect, useRef, useState } from 'react';
import { Moon, X } from 'lucide-react';
import { TonightPickDetails, type TonightProps } from './TonightCard';

interface PlayTonightModalProps extends TonightProps {
  onMinutesChange: (minutes: number) => void;
  onClose: () => void;
}

export function PlayTonightModal({
  picks, minutes, onMinutesChange, onClose, onOpenGame, onStartTimer, onAskCoach, timerActive,
}: PlayTonightModalProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState(String(minutes));
  useEffect(() => {
    const panel = dialog.current!;
    panel.showModal();
    return () => panel.close();
  }, []);

  const updateMinutes = (value: string) => {
    setDraft(value);
    const next = Number(value);
    if (Number.isInteger(next) && next >= 1 && next <= 1440) onMinutesChange(next);
  };
  const valid = Number(draft) === minutes;

  return (
    <dialog
      ref={dialog}
      aria-labelledby="tonight-title"
      onCancel={onClose}
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}
      className="m-auto max-h-[90dvh] w-[calc(100%-1.5rem)] max-w-lg overflow-y-auto overscroll-contain rounded-2xl border border-white/10 bg-[#0e0e1a] p-0 text-white shadow-2xl backdrop:bg-black/70 backdrop:backdrop-blur-sm"
    >
      <header className="sticky top-0 z-10 border-b border-white/10 bg-[#0e0e1a] p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 id="tonight-title" className="flex items-center gap-2 font-semibold"><Moon size={17} className="text-indigo-300" /> Play Tonight</h2>
          <button onClick={onClose} aria-label="Close Play Tonight" className="rounded-lg p-2 text-white/60 hover:bg-white/10 hover:text-white"><X size={16} /></button>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor="tonight-minutes" className="text-sm text-white/80">How much time do you have?</label>
          <div className="flex items-center gap-2 text-xs text-white/70">
            <input
              id="tonight-minutes"
              type="number"
              inputMode="numeric"
              min={1} max={1440} step={1}
              value={draft}
              aria-invalid={!valid}
              onChange={event => updateMinutes(event.target.value)}
              className="w-20 rounded-lg border border-white/15 bg-white/5 px-2 py-2 text-sm text-white"
            />
            min
          </div>
        </div>
        {!valid && <p role="alert" className="mt-2 text-xs text-amber-300">Enter 1–1440 whole minutes. Showing picks for {minutes} min.</p>}
        <div className="mt-3 flex gap-1.5">
          {[30, 60, 90, 180, 300].map(value => (
            <button
              key={value}
              aria-pressed={valid && value === minutes}
              onClick={() => updateMinutes(String(value))}
              className="flex-1 rounded-lg bg-white/5 py-2 text-xs font-medium text-white/60 hover:bg-white/10 aria-pressed:bg-indigo-500/25 aria-pressed:text-indigo-200"
            >
              {value % 60 === 0 ? `${value / 60}h` : `${value}m`}
            </button>
          ))}
        </div>
      </header>
      <div className="space-y-3 p-4">
        {picks.length ? (
          <p className="text-xs leading-5 text-white/60">
            Picks weigh today’s plan, Up Next order, session length and chemistry from your play history.
          </p>
        ) : (
          <p className="py-6 text-center text-sm text-white/60">Add an unfinished game to get a pick for tonight.</p>
        )}
        {picks.map((pick, index) => (
          <section key={pick.game.id} className={index === 0
            ? 'rounded-xl border border-indigo-400/30 bg-indigo-500/10 p-3'
            : 'rounded-xl border border-white/10 bg-white/[0.025] p-3'}>
            {index === 0 && <h3 className="mb-2 text-xs font-semibold text-indigo-300" aria-live="polite">Top pick for {minutes} min<span className="sr-only"> — {pick.game.name}</span></h3>}
            <TonightPickDetails
              pick={pick}
              timerActive={timerActive}
              onOpenGame={game => { onClose(); onOpenGame(game); }}
              onStartTimer={game => { onClose(); onStartTimer(game); }}
              onAskCoach={game => { onClose(); onAskCoach(game); }}
            />
          </section>
        ))}
      </div>
    </dialog>
  );
}
