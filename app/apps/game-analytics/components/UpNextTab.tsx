'use client';

import { useState, useMemo, useEffect, useCallback } from 'react';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  arrayMove,
} from '@dnd-kit/sortable';
import {
  ListOrdered, Search, Plus, Gamepad2, Swords, Sparkles, Brain,
  MessageSquare, TrendingUp, ChevronDown, ChevronUp, RefreshCw,
  Flame, Zap, Map, BookOpen, Trash2, Clock, AlertTriangle, CheckCircle2,
} from 'lucide-react';
import { QueueGameCard } from './QueueGameCard';
import { QueueTimelineStrip } from './QueueTimelineStrip';
import { SuggestedNextRail } from './SuggestedNextRail';
import { WeeklyPlanPanel } from './WeeklyPlanPanel';
import { GameWithMetrics } from '../hooks/useAnalytics';
import { useQueuePreferences } from '../hooks/useQueuePreferences';
import type { useWeeklyPlan } from '../hooks/useWeeklyPlan';
import { Game, PurchaseQueueEntry } from '../lib/types';
import {
  parseLocalDate, getQueueSmartChirps, getQueueRivalry, getEstimatedHoursToReach,
  buildQueueAIContext, SmartChirp, RivalryData, getUserGamingPace,
} from '../lib/calculations';
import {
  buildPlaythroughTimeline, detectGap, getRemainingHours, UpcomingRelease,
} from '../lib/timeline-estimator';
import {
  generateHypeChirps, generateNarrativeThread, generateQueueRoast,
  generateQueueHype, generateQueueAdvice, clearQueueAICache,
} from '../lib/ai-queue-service';
import clsx from 'clsx';

interface UpNextTabProps {
  weeklyPlan: ReturnType<typeof useWeeklyPlan>;
  onPaceChange: (hours: number) => void;
  onPlayDate: (id: string, date: string) => Promise<void>;
  onOpenGame: (gameId: string) => void;
  onOpenCalendar: () => void;
  userId: string | null;
  queuedGames: GameWithMetrics[];
  availableGames: Game[];
  allGames: Game[];
  upcomingEntries?: PurchaseQueueEntry[];
  hideFinished: boolean;
  onToggleHideFinished: () => void;
  onAddToQueue: (gameId: string) => Promise<void>;
  onRemoveFromQueue: (gameId: string) => Promise<void>;
  onReorderQueue: (orderedIds: string[]) => Promise<void>;
  onClearUpcoming?: () => Promise<void>;
  onLogTime?: (game: GameWithMetrics) => void;
  onStartGame?: (game: GameWithMetrics) => void;
  onGoToEstimator?: () => void;
}

type AIMode = 'hype' | 'roast' | 'narrative' | 'advisor' | null;

export function UpNextTab({
  weeklyPlan, onPaceChange, onPlayDate, onOpenGame, onOpenCalendar,
  userId,
  queuedGames,
  availableGames,
  allGames,
  upcomingEntries,
  hideFinished,
  onToggleHideFinished,
  onAddToQueue,
  onRemoveFromQueue,
  onReorderQueue,
  onClearUpcoming,
  onLogTime,
  onStartGame,
  onGoToEstimator,
}: UpNextTabProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [isAddingGames, setIsAddingGames] = useState(false);
  const [aiMode, setAiMode] = useState<AIMode>(null);
  const [aiContent, setAiContent] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiChirps, setAiChirps] = useState<string[]>([]);
  const [aiChirpsLoading, setAiChirpsLoading] = useState(false);
  const [showAISection, setShowAISection] = useState(false);

  // Configure sensors for drag and drop
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 8 },
    }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 200, tolerance: 8 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  // Compute smart chirps
  const smartChirps = useMemo(() => getQueueSmartChirps(queuedGames, allGames), [queuedGames, allGames]);

  // Compute rivalry
  const rivalry = useMemo(() => getQueueRivalry(queuedGames), [queuedGames]);

  // Build AI context
  const aiContext = useMemo(() => {
    if (queuedGames.length === 0) return null;
    return buildQueueAIContext(queuedGames, allGames);
  }, [queuedGames, allGames]);

  // Weekly gaming pace (hours/week over last 4 weeks)
  const weeklyPace = useMemo(() => getUserGamingPace(allGames), [allGames]);

  // Suggestion tuning (thumbs up/down)
  const { prefs, like, dislike, stateOf } = useQueuePreferences(userId);

  // Weekly Plan Autopilot — auto-scheduled day-by-day plan from the queue
  const weeklyHours = weeklyPlan.hoursBudget;
  const hasWeeklyPlanCandidates = useMemo(
    () => queuedGames.some(g => g.queuePosition != null && (g.status === 'Not Started' || g.status === 'In Progress')),
    [queuedGames]
  );

  // Active (unfinished) queue in play order — the basis for timeline + gap
  const activeQueue = useMemo(
    () => queuedGames.filter(g => g.status !== 'Completed' && g.status !== 'Abandoned'),
    [queuedGames]
  );

  // Gap before the next tracked release (synergy with the Buy Queue / Estimator)
  const gap = useMemo(() => {
    if (activeQueue.length === 0) return null;
    const today = parseLocalDate(weeklyPlan.today);
    const timeline = buildPlaythroughTimeline(activeQueue, weeklyHours, today, allGames);
    if (timeline.length === 0) return null;
    const queueEndDate = timeline[timeline.length - 1].endDate;
    const releases: UpcomingRelease[] = (upcomingEntries ?? [])
      .filter(e => e.releaseDate)
      .map(e => ({
        id: e.id,
        name: e.gameName,
        date: parseLocalDate(e.releaseDate!.slice(0, 10)),
        price: e.targetPrice ?? e.currentPrice ?? e.msrpEstimate ?? 70,
        isDayOne: e.isDayOneBuy,
        thumbnail: e.thumbnail,
      }));
    // Only surface a gap banner when there's actually a tracked release ahead.
    const info = detectGap(queueEndDate, releases, weeklyHours);
    return info.nextRelease ? info : null;
  }, [activeQueue, allGames, weeklyHours, upcomingEntries, weeklyPlan.today]);

  const fmtGapDate = (d: Date) => d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  const humanizeGap = (weeks: number) =>
    weeks < 1 ? `${Math.round(weeks * 7)} days` : weeks < 8 ? `${weeks.toFixed(0)} weeks` : `${(weeks / 4.345).toFixed(0)} months`;

  // Queue summary: active game count + total estimated remaining hours
  const queueSummary = useMemo(() => {
    const totalHours = activeQueue.reduce((sum, game) => sum + getRemainingHours(game, allGames), 0);
    const weeks = totalHours / weeklyHours;
    let timeLabel = '';
    if (weeks !== null) {
      if (weeks < 4) timeLabel = `~${Math.round(weeks)}w`;
      else if (weeks < 52) timeLabel = `~${Math.round(weeks / 4.33)}mo`;
      else timeLabel = '1+ year';
    }
    return { count: activeQueue.length, totalHours: Math.round(totalHours), timeLabel };
  }, [activeQueue, weeklyHours, allGames]);

  // "Clear Upcoming" only touches queued games that aren't currently being played.
  const currentlyPlayingCount = useMemo(
    () => queuedGames.filter(g => g.status === 'In Progress').length,
    [queuedGames]
  );
  const clearableCount = useMemo(
    () => queuedGames.filter(g => g.status !== 'In Progress').length,
    [queuedGames]
  );

  // Index of the last In Progress game (for On Deck divider placement)
  const lastHeroIndex = useMemo(() => {
    return queuedGames.reduce((last, game, idx) => game.status === 'In Progress' ? idx : last, -1);
  }, [queuedGames]);

  // Load AI hype chirps on mount (if queue has games)
  useEffect(() => {
    if (aiContext && queuedGames.length >= 2) {
      setAiChirpsLoading(true);
      generateHypeChirps(aiContext)
        .then(setAiChirps)
        .catch(() => setAiChirps([]))
        .finally(() => setAiChirpsLoading(false));
    }
  }, [aiContext, queuedGames.length]);

  // Filter available games by search
  const filteredAvailableGames = useMemo(() => {
    if (!searchQuery.trim()) return availableGames;
    const query = searchQuery.toLowerCase();
    return availableGames.filter(game =>
      game.name.toLowerCase().includes(query) ||
      game.genre?.toLowerCase().includes(query) ||
      game.platform?.toLowerCase().includes(query)
    );
  }, [availableGames, searchQuery]);

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = queuedGames.findIndex(g => g.id === active.id);
    const newIndex = queuedGames.findIndex(g => g.id === over.id);
    if (oldIndex !== -1 && newIndex !== -1) {
      // Renumber from the full displayed order — robust to finished games being
      // floated to the bottom (display index ≠ stored queuePosition otherwise).
      const orderedIds = arrayMove(queuedGames, oldIndex, newIndex).map(g => g.id);
      await onReorderQueue(orderedIds);
    }
  };

  const handleAddGame = async (gameId: string) => {
    await onAddToQueue(gameId);
    setSearchQuery('');
  };

  // AI feature handlers
  const handleAIAction = useCallback(async (mode: AIMode) => {
    if (!aiContext) return;
    if (aiMode === mode) {
      setAiMode(null);
      return;
    }
    setAiMode(mode);
    setAiLoading(true);
    setAiContent('');
    setShowAISection(true);

    try {
      let result = '';
      switch (mode) {
        case 'hype':
          result = await generateQueueHype(aiContext);
          break;
        case 'roast':
          result = await generateQueueRoast(aiContext);
          break;
        case 'narrative':
          result = await generateNarrativeThread(aiContext);
          break;
        case 'advisor':
          result = await generateQueueAdvice(aiContext);
          break;
      }
      setAiContent(result);
    } catch {
      setAiContent('Could not generate content. Try again later.');
    } finally {
      setAiLoading(false);
    }
  }, [aiContext, aiMode]);

  const handleRefreshAI = useCallback(async () => {
    clearQueueAICache();
    if (aiMode && aiContext) {
      setAiLoading(true);
      try {
        let result = '';
        switch (aiMode) {
          case 'hype': result = await generateQueueHype(aiContext); break;
          case 'roast': result = await generateQueueRoast(aiContext); break;
          case 'narrative': result = await generateNarrativeThread(aiContext); break;
          case 'advisor': result = await generateQueueAdvice(aiContext); break;
        }
        setAiContent(result);
      } catch {
        setAiContent('Could not generate content.');
      } finally {
        setAiLoading(false);
      }
    }
    // Also refresh chirps
    if (aiContext) {
      setAiChirpsLoading(true);
      generateHypeChirps(aiContext)
        .then(setAiChirps)
        .catch(() => {})
        .finally(() => setAiChirpsLoading(false));
    }
  }, [aiMode, aiContext]);

  // Determine which chirp to show at which position
  const getChirpForPosition = (index: number): string | null => {
    if (aiChirps.length === 0) return null;
    // chirp[0] = after hero (before #2), chirp[1] = after #2, chirp[2] = after #4, chirp[3] = after last
    if (index === 0 && aiChirps[0]) return aiChirps[0]; // After NOW PLAYING
    if (index === 1 && aiChirps[1]) return aiChirps[1]; // After ON DECK
    if (index === 3 && aiChirps[2]) return aiChirps[2]; // Mid-queue
    if (index === queuedGames.length - 1 && aiChirps[3]) return aiChirps[3]; // End of queue
    return null;
  };

  // Smart chirp for a specific position
  const getSmartChirpForPosition = (index: number): SmartChirp | null => {
    if (index === 0) return smartChirps.find(c => c.type === 'now-playing') || null;
    if (index === 1) return smartChirps.find(c => c.type === 'on-deck') || null;
    return null;
  };

  // Find first completed game index for "Victory Lap" divider
  const firstCompletedIndex = queuedGames.findIndex(g => g.status === 'Completed');

  // Stats chirp
  const statsChirp = smartChirps.find(c => c.type === 'stats');

  const [showWeek, setShowWeek] = useState(false);
  return (
    <div className="space-y-3">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Map size={24} className="text-purple-400" />
          <div>
            <h2 className="text-xl font-semibold text-white">Up Next</h2>
            <p className="text-xs text-white/40">Your gaming roadmap</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onClearUpcoming && clearableCount > 0 && (
            <button
              onClick={async () => {
                if (window.confirm(
                  `Clear ${clearableCount} upcoming game${clearableCount !== 1 ? 's' : ''} from the queue? Your current game${currentlyPlayingCount !== 1 ? 's' : ''} stay${currentlyPlayingCount === 1 ? 's' : ''} put.`
                )) {
                  await onClearUpcoming();
                }
              }}
              title="Clear everything planned for after today (keeps what you're playing now)"
              className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium transition-all bg-white/5 text-white/60 border border-white/5 hover:bg-red-500/10 hover:text-red-400 hover:border-red-500/30"
            >
              <Trash2 size={14} />
              Clear Upcoming
            </button>
          )}
          <button
            onClick={onToggleHideFinished}
            className={clsx(
              'flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium transition-all',
              hideFinished
                ? 'bg-purple-500/20 text-purple-400 border border-purple-500/30'
                : 'bg-white/5 text-white/60 border border-white/5 hover:bg-white/10'
            )}
          >
            Hide Finished
          </button>
          <button
            onClick={() => setIsAddingGames(!isAddingGames)}
            className={clsx(
              'flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium transition-all',
              isAddingGames
                ? 'bg-purple-600 text-white'
                : 'bg-purple-600/20 text-purple-400 hover:bg-purple-600/30'
            )}
          >
            <Plus size={16} />
            Add Games
          </button>
        </div>
      </div>

      {/* Queue Summary */}
      {queuedGames.length > 0 && (
        <div className="flex items-center gap-3 px-4 py-3 bg-gradient-to-r from-purple-500/10 via-purple-500/5 to-transparent border border-purple-500/10 rounded-xl">
          <TrendingUp size={16} className="text-purple-400 shrink-0" />
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-sm font-medium text-white/80">
              {queueSummary.count} game{queueSummary.count !== 1 ? 's' : ''}
            </span>
            <span className="text-white/20">·</span>
            <span className="text-sm text-white/50">~{queueSummary.totalHours}h remaining</span>
            {queueSummary.timeLabel && (
              <>
                <span className="text-white/20">·</span>
                <span className="text-xs text-white/35">est. {queueSummary.timeLabel} at your pace</span>
              </>
            )}
          </div>
        </div>
      )}

      {/* Add Games Section */}
      {isAddingGames && (
        <div className="p-4 bg-white/[0.02] border border-white/5 rounded-xl space-y-3">
          <div className="flex items-center gap-2">
            <Search size={16} className="text-white/30" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search your library..."
              className="min-w-0 flex-1 px-3 py-2 bg-white/[0.03] border border-white/5 text-white rounded-lg text-sm focus:outline-none focus:bg-white/[0.05] focus:border-purple-500/50 transition-all placeholder:text-white/30"
              autoFocus
            />
          </div>
          <div className="max-h-96 overflow-y-auto space-y-2">
            {filteredAvailableGames.length === 0 ? (
              <div className="text-center py-8">
                <Gamepad2 size={32} className="mx-auto mb-2 text-white/10" />
                <p className="text-white/30 text-sm">
                  {searchQuery ? 'No games found' : 'All games are in your queue'}
                </p>
              </div>
            ) : (
              filteredAvailableGames.map((game) => (
                <button
                  key={game.id}
                  onClick={() => handleAddGame(game.id)}
                  className="w-full flex items-center gap-3 p-3 bg-white/[0.02] hover:bg-white/[0.05] border border-white/5 hover:border-purple-500/30 rounded-lg transition-all text-left group"
                >
                  {game.thumbnail && (
                    <img src={game.thumbnail} alt={game.name} className="w-12 h-12 object-cover rounded-lg shrink-0" loading="lazy" />
                  )}
                  <div className="flex-1 min-w-0">
                    <h3 className="text-sm font-medium text-white/90 truncate group-hover:text-purple-400 transition-colors">{game.name}</h3>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      {game.platform && <span className="text-[10px] px-1.5 py-0.5 bg-white/5 rounded text-white/40">{game.platform}</span>}
                      {game.genre && <span className="text-[10px] px-1.5 py-0.5 bg-white/5 rounded text-white/40">{game.genre}</span>}
                      <span className={clsx(
                        'text-[10px] px-1.5 py-0.5 rounded font-medium',
                        game.status === 'Completed' && 'bg-emerald-500/20 text-emerald-400',
                        game.status === 'In Progress' && 'bg-blue-500/20 text-blue-400',
                        game.status === 'Not Started' && 'bg-white/10 text-white/50',
                        game.status === 'Wishlist' && 'bg-purple-500/20 text-purple-400',
                        game.status === 'Abandoned' && 'bg-red-500/20 text-red-400',
                        game.status === 'Pick Up Later' && 'bg-cyan-500/20 text-cyan-400'
                      )}>
                        {game.status === 'Not Started' ? 'Backlog' : game.status === 'Abandoned' ? 'DNF' : game.status}
                      </span>
                    </div>
                  </div>
                  <Plus size={20} className="text-white/30 group-hover:text-purple-400 transition-colors shrink-0" />
                </button>
              ))
            )}
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-2 text-xs">
        {(hasWeeklyPlanCandidates || weeklyPlan.plan) && (
          <button aria-expanded={showWeek} className="rounded-lg bg-emerald-400/10 text-emerald-200 p-2.5" onClick={() => setShowWeek(v => !v)}>
            {showWeek ? 'Hide weekly plan' : weeklyPlan.plan ? `Weekly plan · ${weeklyPlan.adherence}%` : 'Plan my week'}
          </button>
        )}
        {onGoToEstimator && <button className="rounded-lg bg-purple-500/15 text-purple-200 p-2.5" onClick={onGoToEstimator}>Finish dates</button>}
      </div>
      <div hidden={!showWeek}>
        <WeeklyPlanPanel
          weeklyPlan={weeklyPlan}
          queue={queuedGames}
          games={allGames}
          hasCandidates={hasWeeklyPlanCandidates}
          onOpenCalendar={onOpenCalendar}
          onOpenGame={onOpenGame}
        />

      </div>
      <details className="rounded-xl border border-white/10 px-3">
        <summary className="py-3 text-sm text-white/75 cursor-pointer">Pace · {weeklyHours}h/wk, timeline & suggestions</summary>
        <div className="space-y-3 pb-3">
          {/* Projected completion timeline (re-flows live as you reorder) + shared pace */}
          {activeQueue.length > 0 && (
            <div className="space-y-2">
              <QueueTimelineStrip
                key={weeklyPlan.today}
                activeQueue={activeQueue}
                allGames={allGames}
                weeklyHours={weeklyHours}
                onOpenEstimator={onGoToEstimator}
              />
              <div className="flex items-center gap-2 px-1">
                <Clock size={13} className="text-white/35 shrink-0" />
                <span className="text-[11px] text-white/45 shrink-0">Pace</span>
                <input
                  type="range" min="0.5" max={Math.max(40, weeklyHours)} step="0.5"
                  value={weeklyHours}
                  onChange={e => onPaceChange(parseFloat(e.target.value))}
                  className="min-w-0 flex-1 accent-purple-500 h-1"
                  aria-label="Weekly hours pace"
                />
                <span className="text-[11px] font-medium text-white/60 w-16 text-right shrink-0">{weeklyHours}h/wk</span>
                {weeklyPace > 0 && (
                  <button
                    onClick={() => onPaceChange(Math.max(0.5, Math.round(weeklyPace * 10) / 10))}
                    className="text-[10px] text-white/30 hover:text-purple-300 shrink-0 transition-colors"
                    title="Use your recent actual pace"
                  >
                    actual ~{weeklyPace.toFixed(1)}
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Gap before next tracked release */}
          {gap && gap.nextRelease && (
            <div className={clsx(
              'flex items-start gap-2.5 px-4 py-3 rounded-xl border',
              gap.severity === 'long' ? 'border-red-500/25 bg-red-500/5'
                : gap.severity === 'medium' ? 'border-amber-500/25 bg-amber-500/5'
                : 'border-emerald-500/25 bg-emerald-500/5'
            )}>
              {gap.severity === 'short'
                ? <CheckCircle2 size={16} className="text-emerald-400 shrink-0 mt-0.5" />
                : <AlertTriangle size={16} className={clsx('shrink-0 mt-0.5', gap.severity === 'long' ? 'text-red-400' : 'text-amber-400')} />}
              <div className="min-w-0">
                <p className="text-xs text-white/70">
                  You&apos;ll wrap this queue around <strong>{fmtGapDate(gap.queueEndDate)}</strong>
                  {gap.hasGap ? (
                    <> — <strong>{humanizeGap(gap.gapWeeks)}</strong> before <strong>{gap.nextRelease.name}</strong> drops {fmtGapDate(gap.nextRelease.date)}.</>
                  ) : (
                    <> — right as <strong>{gap.nextRelease.name}</strong> drops {fmtGapDate(gap.nextRelease.date)}. Seamless.</>
                  )}
                </p>
                {gap.hasGap && (
                  <p className="text-[11px] text-white/35 mt-0.5">Fill it from the suggestions below, or check the estimator for deals.</p>
                )}
              </div>
            </div>
          )}

          {/* Curatable suggestions — pick what fits next, teach it what you like */}
          <SuggestedNextRail
            availableGames={availableGames}
            prefs={prefs}
            onAdd={(id) => { onAddToQueue(id); }}
            onLike={like}
            onDislike={dislike}
            stateOf={stateOf}
          />

          {/* Smart Chirp Banner (secondary) */}
          {statsChirp && queuedGames.length > 0 && (
            <div className="flex items-center gap-3 px-4 py-2 bg-white/[0.02] border border-white/5 rounded-xl">
              <div>
                <span className="text-xs text-white/50">{statsChirp.text}</span>
                {statsChirp.subtext && (
                  <span className="text-xs text-white/30 block sm:inline sm:ml-2">{statsChirp.subtext}</span>
                )}
              </div>
            </div>
          )}

          {/* AI Feature Buttons */}
          {queuedGames.length >= 2 && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  onClick={() => handleAIAction('hype')}
                  className={clsx(
                    'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all',
                    aiMode === 'hype'
                      ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                      : 'bg-white/5 text-white/50 hover:text-emerald-400 hover:bg-emerald-500/10'
                  )}
                >
                  <Flame size={14} />
                  Hype Me
                </button>
                <button
                  onClick={() => handleAIAction('roast')}
                  className={clsx(
                    'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all',
                    aiMode === 'roast'
                      ? 'bg-red-500/20 text-red-400 border border-red-500/30'
                      : 'bg-white/5 text-white/50 hover:text-red-400 hover:bg-red-500/10'
                  )}
                >
                  <Zap size={14} />
                  Roast Me
                </button>
                <button
                  onClick={() => handleAIAction('narrative')}
                  className={clsx(
                    'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all',
                    aiMode === 'narrative'
                      ? 'bg-blue-500/20 text-blue-400 border border-blue-500/30'
                      : 'bg-white/5 text-white/50 hover:text-blue-400 hover:bg-blue-500/10'
                  )}
                >
                  <BookOpen size={14} />
                  My Season
                </button>
                <button
                  onClick={() => handleAIAction('advisor')}
                  className={clsx(
                    'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all',
                    aiMode === 'advisor'
                      ? 'bg-purple-500/20 text-purple-400 border border-purple-500/30'
                      : 'bg-white/5 text-white/50 hover:text-purple-400 hover:bg-purple-500/10'
                  )}
                >
                  <Brain size={14} />
                  Queue Advisor
                </button>
              </div>

              {/* AI Content Panel */}
              {showAISection && aiMode && (
                <div className={clsx(
                  'relative p-4 rounded-xl border transition-all',
                  aiMode === 'hype' && 'bg-emerald-500/5 border-emerald-500/15',
                  aiMode === 'roast' && 'bg-red-500/5 border-red-500/15',
                  aiMode === 'narrative' && 'bg-blue-500/5 border-blue-500/15',
                  aiMode === 'advisor' && 'bg-purple-500/5 border-purple-500/15',
                )}>
                  {aiLoading ? (
                    <div className="ai-shimmer rounded-lg p-6 text-center">
                      <Sparkles size={20} className="mx-auto mb-2 text-white/20" />
                      <p className="text-xs text-white/30">AI is thinking...</p>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-start justify-between gap-3">
                        <p className="text-sm text-white/70 leading-relaxed whitespace-pre-line">{aiContent}</p>
                        <button
                          onClick={handleRefreshAI}
                          className="shrink-0 p-1.5 text-white/20 hover:text-white/50 transition-colors"
                          title="Regenerate"
                        >
                          <RefreshCw size={14} />
                        </button>
                      </div>
                      <div className="mt-2 flex items-center gap-1">
                        <Sparkles size={10} className="text-white/15" />
                        <span className="text-[10px] text-white/15">AI-generated</span>
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Rivalry Card */}
          {rivalry && (
            <RivalryCard rivalry={rivalry} />
          )}

        </div>
      </details>

      {/* Queue List with Journey Path */}
      {queuedGames.length === 0 ? (
        <div className="text-center py-16">
          <Map size={48} className="mx-auto mb-4 text-white/10" />
          <p className="text-white/30 text-sm">Your queue is empty</p>
          <p className="text-white/20 text-xs mt-1">Add games to plan your gaming journey</p>
        </div>
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={handleDragEnd}
        >
          <SortableContext
            items={queuedGames.map(g => g.id)}
            strategy={verticalListSortingStrategy}
          >
            <div className="journey-path space-y-2">
              {queuedGames.map((game, index) => {
                const isHero = game.status === 'In Progress';
                const estimatedHours = getEstimatedHoursToReach(queuedGames, index);
                const aiChirp = getChirpForPosition(index);
                const smartChirp = getSmartChirpForPosition(index);
                const isFirstCompleted = index === firstCompletedIndex && firstCompletedIndex > 0;
                // "On Deck" shows after the last In Progress hero, before the first non-hero
                const showOnDeck = index === lastHeroIndex && lastHeroIndex >= 0 && index < queuedGames.length - 1;

                return (
                  <div key={game.id}>
                    {/* Victory Lap divider before first completed game */}
                    {isFirstCompleted && (
                      <div className="chirp-enter flex items-center gap-3 py-3 px-2">
                        <div className="flex-1 h-px bg-gradient-to-r from-emerald-500/30 to-transparent" />
                        <span className="text-[10px] font-bold text-emerald-400/60 tracking-widest uppercase">Victory Lap</span>
                        <div className="flex-1 h-px bg-gradient-to-l from-emerald-500/30 to-transparent" />
                      </div>
                    )}

                    {/* Game Card */}
                    <QueueGameCard
                      onOpen={() => onOpenGame(game.id)}
                      game={game}
                      position={index + 1}
                      isHero={isHero}
                      estimatedHoursAway={estimatedHours}
                      weeklyPace={weeklyHours}
                      allGames={allGames}
                      onRemove={() => onRemoveFromQueue(game.id)}
                      onLogTime={onLogTime ? () => onLogTime(game) : undefined}
                      onStartGame={onStartGame ? () => onStartGame(game) : undefined}
                    />

                    {['Not Started', 'In Progress', 'Pick Up Later'].includes(game.status) && (
                      <EarliestPlayDate key={game.playNotBefore} name={game.name} today={weeklyPlan.today}
                        value={game.playNotBefore} onSave={date => onPlayDate(game.id, date)} />
                    )}

                    {/* Smart chirp after card (template-based) */}
                    {smartChirp && index <= 1 && !aiChirp && (
                      <ChirpBubble
                        text={smartChirp.text}
                        subtext={smartChirp.subtext}
                        color={smartChirp.color || '#8b5cf6'}
                        type={smartChirp.type}
                      />
                    )}

                    {/* AI chirp after card */}
                    {aiChirp && (
                      <ChirpBubble
                        text={aiChirp}
                        color="#8b5cf6"
                        type="ai"
                        isAI
                      />
                    )}

                    {/* "On Deck" label after last Now Playing hero */}
                    {showOnDeck && (
                      <div className="chirp-enter flex items-center gap-3 py-2 px-2">
                        <div className="flex-1 h-px bg-gradient-to-r from-yellow-500/20 to-transparent" />
                        <span className="text-[10px] font-bold text-yellow-400/50 tracking-widest uppercase">On Deck</span>
                        <div className="flex-1 h-px bg-gradient-to-l from-yellow-500/20 to-transparent" />
                      </div>
                    )}

                    {/* Deep backlog divider */}
                    {index === 4 && queuedGames.length > 5 && (
                      <div className="chirp-enter flex items-center gap-3 py-2 px-2">
                        <div className="flex-1 h-px bg-gradient-to-r from-white/10 to-transparent" />
                        <span className="text-[10px] font-bold text-white/20 tracking-widest uppercase">The Deep End</span>
                        <div className="flex-1 h-px bg-gradient-to-l from-white/10 to-transparent" />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </SortableContext>
        </DndContext>
      )}

      {/* Ghost Card - Add more */}
      {queuedGames.length > 0 && !isAddingGames && (
        <button
          onClick={() => setIsAddingGames(true)}
          className="w-full flex items-center justify-center gap-2 py-4 border-2 border-dashed border-white/5 hover:border-purple-500/20 rounded-xl text-white/20 hover:text-purple-400/50 transition-all text-xs"
        >
          <Plus size={14} />
          Add another game to the queue
        </button>
      )}
    </div>
  );
}

// ===== CHIRP BUBBLE COMPONENT =====

function ChirpBubble({ text, subtext, color, type, isAI }: {
  text: string;
  subtext?: string;
  color: string;
  type: string;
  isAI?: boolean;
}) {
  return (
    <div className="chirp-enter flex items-start gap-2 pl-10 pr-4 py-1.5">
      <div
        className="w-1.5 h-1.5 rounded-full mt-1.5 shrink-0"
        style={{ backgroundColor: color }}
      />
      <div className="min-w-0">
        <p className="text-xs text-white/45 leading-relaxed">{text}</p>
        {subtext && (
          <p className="text-[10px] text-white/25 mt-0.5">{subtext}</p>
        )}
        {isAI && (
          <span className="inline-flex items-center gap-0.5 mt-0.5">
            <Sparkles size={8} className="text-white/10" />
            <span className="text-[8px] text-white/10">AI</span>
          </span>
        )}
      </div>
    </div>
  );
}

// ===== RIVALRY CARD COMPONENT =====

function RivalryCard({ rivalry }: { rivalry: RivalryData }) {
  return (
    <div className="p-4 bg-gradient-to-r from-red-500/5 via-white/[0.02] to-blue-500/5 border border-white/5 rounded-xl">
      <div className="text-[10px] font-bold text-white/30 tracking-widest uppercase mb-3 text-center">
        Battle for Your Attention
      </div>

      <div className="flex items-center gap-3">
        {/* Game 1 */}
        <div className="flex-1 text-center">
          {rivalry.game1.thumbnail && (
            <img src={rivalry.game1.thumbnail} alt={rivalry.game1.name} className="w-12 h-12 object-cover rounded-lg mx-auto mb-2" loading="lazy" />
          )}
          <p className="text-xs font-medium text-white/80 truncate">{rivalry.game1.name}</p>
          <p className="text-[10px] text-white/40">{rivalry.game1.hours}h · {rivalry.game1.sessions} sessions</p>
          <p className={clsx(
            'text-[10px] font-medium mt-1',
            rivalry.winnerName === rivalry.game1.name ? 'text-emerald-400' : 'text-red-400/60'
          )}>
            {rivalry.winnerName === rivalry.game1.name ? 'WINNING' : `${rivalry.game1.daysSinceLastPlay}d ago`}
          </p>
        </div>

        {/* VS */}
        <div className="vs-flash flex items-center justify-center w-10 h-10 rounded-full bg-white/5 border border-white/10 shrink-0">
          <Swords size={18} className="text-white/40" />
        </div>

        {/* Game 2 */}
        <div className="flex-1 text-center">
          {rivalry.game2.thumbnail && (
            <img src={rivalry.game2.thumbnail} alt={rivalry.game2.name} className="w-12 h-12 object-cover rounded-lg mx-auto mb-2" loading="lazy" />
          )}
          <p className="text-xs font-medium text-white/80 truncate">{rivalry.game2.name}</p>
          <p className="text-[10px] text-white/40">{rivalry.game2.hours}h · {rivalry.game2.sessions} sessions</p>
          <p className={clsx(
            'text-[10px] font-medium mt-1',
            rivalry.winnerName === rivalry.game2.name ? 'text-emerald-400' : 'text-red-400/60'
          )}>
            {rivalry.winnerName === rivalry.game2.name ? 'WINNING' : `${rivalry.game2.daysSinceLastPlay}d ago`}
          </p>
        </div>
      </div>

      {/* Insight */}
      <p className="text-xs text-white/30 text-center mt-3 italic">{rivalry.insight}</p>
    </div>
  );
}

function EarliestPlayDate({ name, today, value, onSave }: {
  name: string;
  today: string;
  value?: string;
  onSave: (date: string) => Promise<void>;
}) {
  const [date, setDate] = useState(value && value >= today ? value : '');
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  async function save(next: string) {
    setSaving(true);
    setFailed(false);
    try {
      await onSave(next);
    } catch {
      setFailed(true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <details className="px-3 text-xs text-gray-400">
      <summary className="cursor-pointer py-3">
        {value && value > today ? <span className="text-cyan-300">Play from {value}</span> : 'Set earliest play date'}
      </summary>
      <form className="flex flex-wrap items-center gap-2 pb-2" onSubmit={event => {
        event.preventDefault();
        void save(date);
      }}>
        <input type="date" required min={today} value={date} disabled={saving}
          aria-label={`Earliest play date for ${name}`} onChange={event => setDate(event.target.value)}
          className="min-w-0 rounded-lg bg-white/10 p-2 text-base text-white [color-scheme:dark]" />
        <button disabled={saving || !date || date === value} className="rounded-lg bg-cyan-400/10 p-3 text-cyan-300 disabled:opacity-50">Save</button>
        {value && <button type="button" disabled={saving} className="p-3" onClick={() => void save('')}>Clear</button>}
        {failed && <span role="alert" className="text-red-300">Couldn’t save. Try again.</span>}
      </form>
    </details>
  );
}
