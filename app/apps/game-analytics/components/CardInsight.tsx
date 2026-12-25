'use client';

import { Sparkles } from 'lucide-react';
import type { GameWithMetrics } from '../hooks/useAnalytics';
import type { Game } from '../lib/types';
import { toDateKey } from '../lib/calculations';
import { cardInsight } from '../lib/card-insight';

interface CardInsightProps {
  game: GameWithMetrics;
  allGames: Game[];
  aiQuip?: string;
  today?: string;
  onAsk: () => void;
}

export function CardInsight({ game, allGames, aiQuip, today = toDateKey(new Date()), onAsk }: CardInsightProps) {
  const insight = cardInsight(game, allGames, today, aiQuip);
  return (
    <div className="flex min-w-0 items-center gap-1">
      <p className="min-w-0 flex-1 line-clamp-2 break-words text-xs leading-4 text-white/75" title={insight}>
        {insight}
      </p>
      <button type="button" aria-label={`Ask Assistant about ${game.name}`}
        onClick={event => { event.stopPropagation(); onAsk(); }}
        className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1 rounded-lg px-1 text-xs font-medium text-violet-200 hover:bg-violet-400/10 focus-visible:ring-2 focus-visible:ring-violet-300">
        <Sparkles size={14} aria-hidden /> Ask
      </button>
    </div>
  );
}
