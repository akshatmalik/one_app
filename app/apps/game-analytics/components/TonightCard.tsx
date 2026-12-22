'use client';

import Image from 'next/image';
import { ChevronRight, Gamepad2, Moon, NotebookPen, Play, SlidersHorizontal, Sparkles } from 'lucide-react';
import type { GameWithMetrics } from '../hooks/useAnalytics';
import type { TonightPick } from '../lib/tonight';

export interface TonightProps {
  picks: TonightPick[];
  minutes: number;
  onOpenGame: (game: GameWithMetrics) => void;
  onAskCoach: (game: GameWithMetrics) => void;
  onStartTimer: (game: GameWithMetrics) => void;
  timerActive?: boolean;
}

type PickProps = Omit<TonightProps, 'picks' | 'minutes'> & { pick: TonightPick };

export function TonightPickDetails({ pick, onOpenGame, onAskCoach, onStartTimer, timerActive }: PickProps) {
  const { game, latestNote, latestNoteDate } = pick;
  return (
    <div className="flex flex-wrap items-center gap-3">
      <div className="min-w-0 flex-[1_1_19rem]">
        <button
          onClick={() => onOpenGame(game)}
          className="group flex w-full items-center gap-3 text-left rounded-lg"
          aria-label={`Open ${game.name}`}
        >
          {game.thumbnail ? (
            <Image unoptimized width={64} height={64} className="size-16 shrink-0 rounded-xl object-cover" src={game.thumbnail} alt="" />
          ) : (
            <span className="grid size-16 shrink-0 place-items-center rounded-xl bg-indigo-400/10 text-indigo-300"><Gamepad2 size={26} /></span>
          )}
          <span className="min-w-0">
            <span className="flex items-center gap-1 font-semibold text-white group-hover:text-indigo-200">
              <span className="truncate">{game.name}</span><ChevronRight size={15} className="shrink-0 text-indigo-300" />
            </span>
            <span className="block text-xs leading-5 text-indigo-200">{pick.reason}</span>
            <span className="block text-xs leading-5 text-white/65">{pick.fit} · {pick.chemistryGrade} chemistry</span>
          </span>
        </button>
        {latestNote && (
          <p className="mt-3 flex items-start gap-2 text-xs leading-5 text-white/70">
            <NotebookPen size={14} className="mt-0.5 shrink-0 text-indigo-300" />
            <span className="line-clamp-2 break-words">
              <span className="text-white/50">Last note · {latestNoteDate} </span>“{latestNote}”
            </span>
          </p>
        )}
      </div>
      <div className="flex flex-wrap gap-2 text-xs font-semibold">
        <button
          onClick={() => onStartTimer(game)}
          disabled={timerActive}
          className="flex items-center gap-1.5 rounded-lg bg-indigo-500 px-3 py-2.5 text-white hover:bg-indigo-400 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <Play size={13} fill="currentColor" /> {timerActive ? 'Timer active' : 'Start timer'}
        </button>
        <button
          onClick={() => onAskCoach(game)}
          className="flex items-center gap-1.5 rounded-lg bg-white/[0.06] px-3 py-2.5 text-indigo-200 hover:bg-white/10"
        >
          <Sparkles size={14} /> Ask Coach
        </button>
      </div>
    </div>
  );
}

export function TonightCard({ picks, minutes, onChange, ...actions }: TonightProps & { onChange: () => void }) {
  if (!picks.length) return null;
  return (
    <section className="rounded-2xl border border-indigo-400/25 bg-gradient-to-br from-indigo-500/15 to-violet-500/[0.04] px-4 pb-4 pt-3 sm:px-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-indigo-200">
          <Moon size={15} /> Play Tonight <span className="font-normal text-indigo-200/70">· {minutes} min</span>
        </h3>
        <button onClick={onChange} className="flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs text-indigo-200 hover:bg-white/10">
          <SlidersHorizontal size={13} /> Change
        </button>
      </div>
      <TonightPickDetails pick={picks[0]} {...actions} />
    </section>
  );
}
