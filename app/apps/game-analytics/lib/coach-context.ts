import { format, startOfWeek, subDays } from 'date-fns';
import { getTotalHours, parseLocalDate, resolveQueuePrice } from './calculations';
import { buildPlaythroughTimeline, gameForecast, getRemainingHours } from './timeline-estimator';
import type { Game, PurchaseQueueEntry } from './types';
import type { TonightPick } from './tonight';
import { findPurchaseGame } from './purchase';
import { entryKey, type StoredWeeklyPlan } from './weekly-plan-storage';
import type { GamingView } from '../components/GamingNavigation';

export interface CoachPlanning {
  view: GamingView;
  today: string;
  focus?: Game;
  picks: TonightPick[];
  minutes: number;
  weeklyHours: number;
  plan: StoredWeeklyPlan | null;
  purchases: PurchaseQueueEntry[];
  annualBudget: number | null;
  yearSpent: number;
}

const round = (n: number) => Math.round(n * 100) / 100;

export function coachSnapshot(
  games: Game[], planning: CoachPlanning, includeNotes: boolean, includeBudget: boolean,
) {
  const { view, today, focus, picks, minutes, weeklyHours, plan, purchases, annualBudget, yearSpent } = planning;
  const date = parseLocalDate(today);
  const monday = format(startOfWeek(date, { weekStartsOn: 1 }), 'yyyy-MM-dd');
  const month = format(subDays(date, 29), 'yyyy-MM-dd');
  const owned = games.filter(g => g.status !== 'Wishlist');
  const active = owned.filter(g => g.queuePosition != null && g.status !== 'Completed' && g.status !== 'Abandoned')
    .sort((a, b) => a.queuePosition! - b.queuePosition!);
  const timeline = buildPlaythroughTimeline(focus ? active : active.slice(0, 10), weeklyHours, date, games);
  const recent = owned.map(game => {
    const logs = game.playLogs?.filter(l => l.date >= month && l.date <= today) ?? [];
    const hours = logs.reduce((s, l) => s + l.hours, 0);
    const week = logs.reduce((s, l) => s + (l.date >= monday ? l.hours : 0), 0);
    return { name: game.name, hours, week };
  }).filter(game => game.hours > 0).sort((a, b) => b.hours - a.hours);
  const committed = purchases.filter(p => {
    if (p.purchased || p.intent !== 'committed') return false;
    const linked = findPurchaseGame(p, games);
    return !linked || linked.status === 'Wishlist';
  });
  const nextRelease = [
    ...committed.map(p => ({ date: p.releaseDate, name: p.gameName, source: 'Buy Queue' })),
    ...games.filter(g => g.status === 'Wishlist' && !committed.some(p => p.gameId === g.id))
      .map(g => ({ date: g.releaseDate, name: g.name, source: 'Wishlist' })),
  ].filter((r): r is { name: string; date: string; source: string } =>
    !!r.date && /^\d{4}-\d{2}-\d{2}$/.test(r.date) && r.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date))[0];
  const cost = (p: PurchaseQueueEntry) => p.targetPrice ?? p.currentPrice ?? p.msrpEstimate;
  const planned = committed.reduce((sum, p) => sum + resolveQueuePrice(p, { kind: 'deal' }), 0);
  const focusLogs = [...(focus?.playLogs ?? [])].reverse().filter(l => l.date <= today)
    .sort((a, b) => b.date.localeCompare(a.date));

  // Explicit projection keeps raw records, identifiers, reviews and private text out
  // of prompts. The optional recap includes only notes selected by the player.
  return {
    view, today, nextRelease,
    library: {
      owned: owned.length,
      finished: owned.filter(g => g.status === 'Completed').length,
      unplayed: owned.filter(g => g.status === 'Not Started').length,
      favorites: owned.filter(g => g.rating > 0).sort((a, b) => b.rating - a.rating).slice(0, 5)
        .map(g => ({ name: g.name, genre: g.genre, rating: g.rating })),
    },
    focus: focus && {
      forecast: gameForecast(focus, timeline, weeklyHours, date, games),
      name: focus.name, platform: focus.platform, genre: focus.genre, status: focus.status,
      hours: round(getTotalHours(focus)), rating: focus.rating || null,
      estimatedHoursLeft: focus.status === 'Completed' ? 0 : round(getRemainingHours(focus, games)),
      lastSessions: focusLogs.slice(0, 3).map(l => ({ date: l.date, hours: round(l.hours), mood: l.mood, vibe: l.vibe })),
      notes: includeNotes ? focusLogs.filter(l => l.notes?.trim()).slice(0, 3)
        .map(l => ({ date: l.date, note: l.notes!.slice(0, 500) })) : undefined,
    },
    activity: {
      weekStarts: monday,
      weekHours: round(recent.reduce((sum, g) => sum + g.week, 0)),
      last30DaysHours: round(recent.reduce((sum, g) => sum + g.hours, 0)),
      topGamesLast30Days: recent.slice(0, 8).map(g => ({ name: g.name, hours: round(g.hours), weekHours: round(g.week) })),
    },
    tonight: { minutes, options: picks.map(({ game, fit, reason, avgMinutes, plannedMinutes }) => ({
      name: game.name, genre: game.genre, status: game.status, fit, reason, avgMinutes, plannedMinutes,
    })) },
    weeklyHours,
    week: plan?.entries.map(e => ({
      date: e.date, name: e.gameName, plannedHours: e.plannedHours, done: !!plan.entryState[entryKey(e)]?.done,
    })),
    queue: timeline.slice(0, 10).map(row => ({
      name: row.game.name, remainingHours: round(row.remainingHours), estimatedFinish: row.remainingHours > 0 ? format(row.endDate, 'yyyy-MM-dd') : null,
    })),
    upcomingWishlist: games.filter(g => g.status === 'Wishlist' && g.releaseDate && g.releaseDate >= today)
      .sort((a, b) => a.releaseDate!.localeCompare(b.releaseDate!)).slice(0, 6)
      .map(g => ({ name: g.name, release: g.releaseDate, interest: g.releaseExcitement })),
    purchases: committed.slice(0, 10).map(p => ({
      name: p.gameName, release: p.releaseDate, dayOne: p.isDayOneBuy,
      plannedPrice: includeBudget ? cost(p) : undefined,
    })),
    budget: includeBudget ? {
      year: date.getFullYear(), annualBudget, yearSpent: round(yearSpent), plannedAtTargetPrices: round(planned),
      unpriced: committed.filter(p => cost(p) == null).length,
      estimatedLeftAfterPlans: annualBudget === null ? null : round(annualBudget - yearSpent - planned),
    } : undefined,
  };
}

export type CoachSnapshot = ReturnType<typeof coachSnapshot>;

export function coachQuestions({ view, focus, tonight: { minutes }, budget }: CoachSnapshot): string[] {
  if (focus) {
    const questions = focus.status === 'Wishlist'
      ? ['How does this game fit my tastes?', 'Compare this with similar games I already own.']
      : focus.status === 'Completed' || focus.status === 'Abandoned'
        ? ['Summarize my time with this game.', 'What should I try next based on this game?']
        : [`Give me a spoiler-free ${minutes}-minute plan for this game.`, focus.forecast?.estimatedFinish ? 'When could I finish this game and what comes next?' : 'How does this fit into my weekly plan?'];
    if (focus.notes?.length) questions.unshift('Remind me where I stopped using only my notes. Give me one next step.');
    return questions;
  }
  switch (view) {
    case 'buy-queue':
      return [budget ? 'Which purchases fit my remaining budget? Flag unknown prices.' : 'Which purchases could I delay based on my play queue?',
        'Which upcoming releases conflict with my current play plan?'];
    case 'up-next':
    case 'estimator':
      return ['Which game could I finish before my next release?', 'Suggest one change to free up time this week.'];
    case 'release-radar':
    case 'discover':
      return ['Which upcoming game best matches my favorites?', 'Find a change of pace based on my recent games.'];
    case 'timeline':
    case 'stats':
    case 'leaderboard':
      return ['Recap my week compared with my last 30 days.', 'Which games have taken most of my time lately?'];
    case 'games':
      return ['What should I play from my backlog?', 'Which paused game is worth picking up again?'];
    case 'today':
      return [`Choose a game for ${minutes} minutes and explain the tradeoff.`, 'How am I doing against my weekly plan?'];
  }
}
