'use client';

import { GameArtwork } from './GameArtwork';

import { useEffect, useRef, useState } from 'react';
import { Heart, Trophy, Flame } from 'lucide-react';
import type { GameWithMetrics } from '../hooks/useAnalytics';
import type { Game, GameRanking, GameRecommendation, GameTier, PurchaseQueueEntry } from '../lib/types';
import { formatReleaseDate } from '../lib/release-date';
import { gameForecast, type TimelineSegment } from '../lib/timeline-estimator';
import { getGameStreak, getCardMoodPulse, getCardRarity, getRelationshipStatus, parseLocalDate } from '../lib/calculations';
import { lenses, lensMetric, resolveLens, type Lens } from '../lib/card-lens';
import { cardFace, cardSwipe } from '../lib/card-face';
import { CardPurchase } from './CardPurchase';
import { cardPurchaseEntry } from '../lib/card-purchase';
import type { CardRank } from '../lib/card-rank';
import { CardInsight } from './CardInsight';
import { CardHistory } from './CardHistory';
import { ProgressRing } from './ProgressRing';

export interface CardSettings {
  standings: Map<string, CardRank>;
  lens: Lens;
  today: string;
  weeklyHours: number;
  timeline: TimelineSegment[];
  entries: PurchaseQueueEntry[];
  subscriptions: GameRecommendation[];
  onPlan: (game: Game) => void;
  onAsk: (game: Game) => void;
  onTimer: (game: GameWithMetrics) => void;
  onCompare: (game: GameWithMetrics) => void;
  timer?: { id: string; paused: boolean; minutes: number };
}

interface Props {
  game: GameWithMetrics;
  allGames: Game[];
  settings: CardSettings;
  compact: boolean;
  tintColor?: string;
  eloRanking?: GameRanking;
  eloTierRank?: { tier: GameTier; rank: number };
  gameTier?: GameTier;
  aiQuip?: string;
  sortBy: string;
  isInQueue: boolean;
  onClick: () => void;
  onStartGame: () => void;
  onLog: () => void;
  onQueue: () => void;
  onComplete: () => Promise<void>;
}

export function useCardStyle() {
  const [lens, setLens] = useState<Lens>('Auto');
  function changeLens(next: Lens) {
    setLens(next);
    try { localStorage.setItem('ga-card-lens', next); } catch { /* session only */ }
  }
  const [enhanced, setEnhanced] = useState(false);
  useEffect(() => {
    try {
      setEnhanced(localStorage.getItem('ga-card-style') === 'enhanced');
      const preference = localStorage.getItem('ga-card-lens');
      const saved = lenses.find(item => item === preference);
      if (saved) setLens(saved);
    } catch { /* session only */ }
  }, []);
  function choose(next: boolean) {
    setEnhanced(next);
    try { localStorage.setItem('ga-card-style', next ? 'enhanced' : 'classic'); } catch { /* session only */ }
  }
  return { enhanced, choose, lens, changeLens };
}

export function CardStylePicker({ enhanced, choose }: ReturnType<typeof useCardStyle>) {
  return <div aria-label="Card style" role="group" className="flex rounded-xl bg-white/5 p-1 text-xs">
    {['Classic', 'Enhanced'].map((name, index) => <button key={name} aria-pressed={enhanced === !!index}
      onClick={() => choose(!!index)} className="min-h-11 rounded-lg px-3 text-white/65 aria-pressed:bg-indigo-400/20 aria-pressed:text-indigo-100">{name}</button>)}
  </div>;
}

export function CardLenses({ lens, changeLens, sort }: ReturnType<typeof useCardStyle> & { sort: string }) {
  return <div role="group" aria-label="Card lens" className="mb-3 flex min-w-0 gap-1 overflow-x-auto overscroll-x-contain text-xs">
    {lenses.map(item => <button key={item} aria-pressed={lens === item} onClick={() => changeLens(item)}
      className="min-h-11 shrink-0 rounded-xl bg-white/5 px-3 text-white/70 aria-pressed:bg-cyan-400/15 aria-pressed:text-cyan-100">
      {item === 'Auto' ? 'Auto · ' + resolveLens(item, sort) : item}
    </button>)}
  </div>;
}

export function EnhancedCard(props: Props) {
  const { game, allGames, compact, tintColor, onClick, onLog, settings } = props;
  const rank = settings.standings.get(game.id);
  const tier = props.eloTierRank?.tier ?? props.gameTier;
  const streak = getGameStreak(game);
  const wins = game.awards?.length ?? 0;
  const rarity = getCardRarity(game);
  const relationship = getRelationshipStatus(game, allGames);
  const pulse = getCardMoodPulse(game);
  const face = cardFace(game, settings.today);
  const lens = resolveLens(settings.lens, props.sortBy);
  const forecast = (game.status === 'In Progress' || props.isInQueue || lens === 'Plan')
    ? gameForecast(game, settings.timeline, settings.weeklyHours, parseLocalDate(settings.today), allGames) : null;
  const metric = lensMetric(lens, game, settings.today, forecast, props.eloRanking);
  const hero = { ...face, ...metric, detail: metric?.detail ?? face.detail };
  const [flipped, setFlipped] = useState(false);
  const card = useRef<HTMLDivElement>(null);
  const flipButton = useRef<HTMLButtonElement>(null);
  const flip = (back: boolean) => {
    setFlipped(back);
    requestAnimationFrame(() => {
      const target = back ? card.current?.querySelector<HTMLButtonElement>('.card-flip-back button') : flipButton.current;
      target?.focus({ preventScroll: true });
    });
  };
  const [finishing, setFinishing] = useState(false);
  async function finish() {
    setFinishing(true);
    try { await props.onComplete(); } finally { setFinishing(false); }
  }
  const touch = useRef<{ x: number; y: number } | null>(null);
  const suppressClick = useRef(false);
  const timer = settings.timer?.id === game.id ? settings.timer : undefined;
  const playing = game.status === 'In Progress';
  return <div ref={card} className="card-flip-container" onKeyDown={event => {
    if (flipped && event.key === 'Escape') { event.stopPropagation(); flip(false); }
  }}>
    <div className={`card-flip-inner motion-reduce:!transition-none ${flipped ? 'flipped' : ''}`}>
    <fieldset aria-hidden={flipped} disabled={flipped} className={`card-flip-front min-w-0 relative isolate overflow-hidden rounded-2xl border bg-[#11131f] text-white ${rarity.borderClass || 'border-white/10'}`}>
    <div aria-hidden className="pointer-events-none absolute inset-0 -z-10" style={{ background: `linear-gradient(125deg, ${tintColor ? tintColor+'25' : relationship.cardTint || '#818cf812'}, transparent 90%)` }} />
    <button
      onPointerDown={e => {
        suppressClick.current = false;
        touch.current = e.pointerType === 'touch' && e.isPrimary ? { x:e.clientX, y:e.clientY } : null;
      }}
      onPointerCancel={() => { touch.current = null; }}
      onPointerUp={e => {
        const origin = touch.current;
        touch.current = null;
        if (!origin) return;
        const action = cardSwipe(e.clientX - origin.x, e.clientY - origin.y, hero.actions === 'playing');
        if (!action) return;
        suppressClick.current = true;
        if (action === 'log') onLog();
        else flip(true);
      }}
      onContextMenu={e => {
        e.preventDefault();
        touch.current = null;
        suppressClick.current = true;
        onClick();
      }}
      onClick={e => { if (!suppressClick.current || e.detail === 0) onClick(); }}
      aria-label={`Open ${game.name}`} className={`relative touch-pan-y touch-pinch-zoom select-none flex w-full gap-3 p-3 text-left ${compact ? 'items-center' : 'min-h-36 items-end'}`}>
      {compact ? <GameArtwork src={game.thumbnail} className="h-20 w-16 rounded-xl" />
        : <span className="absolute inset-0 -z-10"><GameArtwork src={game.thumbnail} poster /></span>}
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-1 text-[11px] font-medium text-indigo-100">
          {game.isSpecial && <Heart size={13} className="fill-amber-300 text-amber-300" />}
          {playing ? 'Playing' : game.status} {rarity.tier !== 'common' && ' · ' + rarity.label}
        </span>
        <span className="flex flex-wrap items-center gap-1 text-xs">
          {(tier || rank) && <span className="rounded-md bg-violet-400/20 px-1.5 font-bold text-violet-100">
            {tier}{rank && ' #' + rank.place}
          </span>}
          {wins > 0 ? <span className="inline-flex items-center gap-1 text-amber-200"><Trophy size={12} />{wins}</span>
            : streak.isActive && streak.days > 1 && <span className="inline-flex items-center gap-1 text-orange-200"><Flame size={12} />{streak.days}d</span>}
        </span>
        <span className="line-clamp-2 break-words text-base font-bold leading-tight">{game.name}</span>
        <span className="mt-1 block truncate text-xs text-white/75">{[game.platform, game.genre, relationship.label].filter(Boolean).join(' · ')}</span>
      </span>
      <span className="flex shrink-0 flex-col items-center gap-1 text-center" title={hero.progress == null ? undefined : hero.progress + '% progress'}>
        <ProgressRing progress={hero.progress ?? 0} color={playing ? '#67e8f9' : '#a5b4fc'} size={56}>
          <span className={hero.value.length > 5 ? "text-xs font-bold tabular-nums" : "text-sm font-bold tabular-nums"}>{hero.value}</span>
        </ProgressRing>
        <span className="text-[11px] text-white/75">{hero.label}</span>
      </span>
    </button>
    {hero.detail && <div className="px-3 pb-2 text-xs leading-relaxed text-white/80 tabular-nums">{hero.detail}</div>}
    {rank && lens === 'Rank' && <div className="px-3 pb-2 text-xs text-violet-200">
      {rank.change != null && <span>Last battle {rank.change > 0 ? '+' : ''}{rank.change} Elo · </span>}
      {rank.rival ? 'Closest rival · ' + rank.rival : 'All-time #' + rank.place}
    </div>}
    {game.status === 'Wishlist' && <div className="mx-3 mb-2 rounded-lg bg-indigo-400/[0.07] px-2 py-1.5 empty:hidden">
      <CardPurchase game={game} games={allGames} entries={settings.entries} subscriptions={settings.subscriptions} today={settings.today} />
    </div>}
    {forecast?.estimatedFinish && <div className="mx-3 mb-2 rounded-lg bg-cyan-300/[0.06] px-2 py-1.5 text-xs leading-relaxed text-cyan-100">
        <p>{forecast.queued ? 'Est. finish' : 'Solo finish'} · {formatReleaseDate(forecast.estimatedFinish)}
          {hero.sessionsLeft && ` · ~${hero.sessionsLeft} session${hero.sessionsLeft === 1 ? '' : 's'} left`}</p>
        <p className="truncate text-white/65">{forecast.weeklyHours}h/wk{forecast.inferredLength && ' · inferred length'}
          {forecast.next && ' · Next up · ' + forecast.next.name}</p>
    </div>}
    <div className="mx-3 mb-1 border-t border-white/[0.07]">
      <CardInsight game={game} allGames={allGames} today={settings.today} aiQuip={props.aiQuip}
        onAsk={() => settings.onAsk(game)} />
    </div>
    <div className="flex gap-1.5 px-3 pb-3 text-xs font-medium [&_button]:min-h-11 [&_button]:flex-1 [&_button]:rounded-xl [&_button]:px-1">
      {hero.actions === 'purchase' && <button onClick={() => settings.onPlan(game)} className="bg-emerald-400/15 text-emerald-200">Plan purchase</button>}
      {hero.actions === 'playing' && <>
        <button onClick={() => settings.onTimer(game)} disabled={!!settings.timer} className="bg-indigo-400/20 text-indigo-100 disabled:opacity-50">{timer ? (timer.paused ? 'Paused ' : 'Live ') + timer.minutes + 'm' : settings.timer ? 'Timer busy' : 'Timer'}</button>
        <button onClick={onLog} className="bg-white/5">Log time</button>
        <button onClick={finish} disabled={finishing} className="bg-emerald-400/10 text-emerald-200">Finish</button>
      </>}
      {hero.actions === 'start' && <button onClick={props.onStartGame} className="bg-indigo-400/20 text-indigo-100">{game.status === 'Pick Up Later' ? 'Resume' : 'Start'}</button>}
      {(hero.actions === 'start' || hero.actions === 'deferred') &&
        <button onClick={props.onQueue} aria-pressed={props.isInQueue} className="bg-white/5 aria-pressed:text-cyan-200">{props.isInQueue ? 'Unqueue' : 'Up Next'}</button>}
      {hero.actions === 'history' && <button onClick={() => settings.onCompare(game)} className="bg-indigo-400/15 text-indigo-100">Compare</button>}
      {hero.actions !== 'playing' && <button onClick={onClick} className="bg-white/5">Details</button>}
      <button ref={flipButton} onClick={() => flip(true)} aria-label={`Flip ${game.name} to history`} className="bg-white/5 text-indigo-200">Flip</button>
    </div>
    <div className="h-0.5" title={pulse.label} style={{ background: pulse.color }} />
    </fieldset>
    <div className={`card-flip-back flex flex-col overflow-hidden rounded-2xl border bg-[#101321] p-3 ${rarity.borderClass || 'border-white/10'}`}>
      {flipped && <CardHistory game={game} allGames={allGames} onFlip={() => flip(false)} onOpen={onClick} rank={rank} tier={tier}
        purchase={game.status === 'Wishlist' ? cardPurchaseEntry(game, allGames, settings.entries) : undefined} />}
    </div>
    </div>
  </div>;
}
