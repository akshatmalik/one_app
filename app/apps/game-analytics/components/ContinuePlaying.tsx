'use client';

import { useMemo } from 'react';
import Image from 'next/image';
import { Clock, Gamepad2, Play, Trophy } from 'lucide-react';
import type { GameWithMetrics } from '../hooks/useAnalytics';
import { toDateKey } from '../lib/calculations';
import { recentPlaying } from '../lib/continue-playing';
import type { TonightProps } from './TonightCard';

interface ContinuePlayingProps extends Pick<TonightProps, 'onOpenGame' | 'onStartTimer' | 'timerActive'> {
  games: GameWithMetrics[];
  today?: string;
  onLog: (game: GameWithMetrics) => void;
  onFinish?: (game: GameWithMetrics) => void;
}

export function ContinuePlaying({
  games, today = toDateKey(new Date()), onOpenGame, onStartTimer, onLog, onFinish, timerActive,
}: ContinuePlayingProps) {
  const recent = useMemo(() => recentPlaying(games, today), [games, today]);
  if (!recent.length) return null;
  return (
    <section className="min-w-0" aria-label="Continue Playing">
      <h3 className="mb-2 text-sm font-semibold text-white/90">Continue Playing</h3>
      <div className="flex snap-x snap-mandatory gap-2 overflow-x-auto overscroll-x-contain pb-1">
        {recent.map(({ game, recent, progress }) => (
          <article key={game.id} className="min-w-[86%] flex-1 snap-start only:min-w-0 sm:min-w-[17rem] lg:min-w-0 rounded-xl border border-white/10 bg-white/[0.035] p-3">
            <button onClick={() => onOpenGame(game)} aria-label={`Open ${game.name}`} className="flex w-full items-center gap-3 text-left">
              {game.thumbnail ? (
                <Image unoptimized src={game.thumbnail} alt="" width={48} height={48} className="size-12 shrink-0 rounded-lg object-cover" />
              ) : (
                <span className="grid size-12 shrink-0 place-items-center rounded-lg bg-purple-500/10 text-purple-300"><Gamepad2 size={22} /></span>
              )}
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold text-white">{game.name}</span>
                <span className="block text-xs text-indigo-200">{recent || game.platform || 'Playing'}</span>
                <span className="block text-[11px] text-white/60">{progress}</span>
              </span>
            </button>
            <div className="mt-2 flex flex-wrap gap-1 text-xs font-medium">
              <button aria-label={`Start timer for ${game.name}`} onClick={() => onStartTimer(game)} disabled={timerActive}
                className="flex min-h-11 flex-1 items-center justify-center gap-1 rounded-lg bg-indigo-500/20 px-2 text-indigo-200 hover:bg-indigo-500/30 disabled:opacity-50">
                <Play size={13} /> Timer
              </button>
              <button aria-label={`Log time for ${game.name}`} onClick={() => onLog(game)}
                className="flex min-h-11 flex-1 items-center justify-center gap-1 rounded-lg bg-white/5 px-2 text-white/80 hover:bg-white/10">
                <Clock size={13} /> Log
              </button>
              {onFinish && (
                <button aria-label={`Finish ${game.name}`} onClick={() => onFinish(game)}
                  className="flex min-h-11 flex-1 items-center justify-center gap-1 rounded-lg bg-white/5 px-2 text-white/80 hover:bg-white/10">
                  <Trophy size={13} /> Finish
                </button>
              )}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
