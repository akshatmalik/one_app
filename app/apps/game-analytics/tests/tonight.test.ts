import { buildPlaythroughTimeline } from '../lib/timeline-estimator';
import { buildWeek, withSessionProgress } from '../lib/weekly-progress';
import { parseWeekDraft, weekOptions } from '../lib/ai-week-draft';
import test from 'node:test';
import assert from 'node:assert/strict';
import type { GameWithMetrics } from '../hooks/useAnalytics';
import { createChemistryScorer, getGameChemistry } from '../lib/calculations';
import { rankTonight } from '../lib/tonight';
import { entryKey, type StoredWeeklyPlan } from '../lib/weekly-plan-storage';

const today = '2026-12-22';
function game(id: string, overrides: Partial<GameWithMetrics> = {}): GameWithMetrics {
  return {
    id, name: id, userId: 'test', status: 'Not Started', price: 0, rating: 0,
    hours: 0, totalHours: 0, createdAt: today, updatedAt: today,
    metrics: { costPerHour: 0, blendScore: 0, normalizedCost: 0, valueRating: 'Fair', roi: 0, daysToComplete: null },
    ...overrides,
  };
}
function planFor(gameId: string, date = today, done = false): StoredWeeklyPlan {
  const entry = { date, gameId, dayIndex: 2, day: 'Tue', gameName: gameId, plannedHours: 1.5, chemistryScore: 62, reason: '' };
  return {
    weekStart: '2026-12-21', weekEnd: '2026-12-27', weeklyHoursBudget: 10, generatedAt: today,
    entries: [entry], entryState: { [entryKey(entry)]: { done } },
  };
}

test('unfinished plans take priority when they fit, and short windows favor shorter sessions', () => {
  const games = [
    game('short', { queuePosition: 1, status: 'In Progress', playLogs: [{ id: '1', date: today, hours: 0.5 }] }),
    game('planned', { queuePosition: 2 }),
  ];
  const plan = planFor('planned');
  const [top] = rankTonight(games, plan, today, 90);
  assert.equal(top.game.id, 'planned');
  assert.equal(top.plannedMinutes, 90);
  assert.match(top.reason, /today’s plan/);
  assert.match(top.reason, /#2 in Up Next/);
  const [short, longer] = rankTonight(games, plan, today, 32);
  assert.equal(short.game.id, 'short');
  assert.equal(short.avgMinutes, 30);
  assert.match(longer.fit, /58 min over/);
});

test('done and other-day entries have no effect, and Up Next order breaks equal matches', () => {
  const games = [game('later', { queuePosition: 2 }), game('next', { queuePosition: 1 }), game('other')];
  const original = rankTonight(games, null, today, 60);
  assert.deepEqual(original.map(p => p.game.id), ['next', 'later', 'other']);
  assert.deepEqual(rankTonight(games, planFor('later', today, true), today, 60), original);
  assert.deepEqual(rankTonight(games, planFor('later', '2026-12-23'), today, 60), original);
  assert.equal(original[0].avgMinutes, null);
});

test('latest meaningful note uses its own date, with no mutation by either chemistry path', () => {
  const logs = [
    { id: '1', date: '2026-12-21', hours: 1, notes: 'First' },
    { id: '2', date: today, hours: 2, notes: '  ' },
    { id: '3', date: '2026-12-21', hours: 1, notes: 'At the gate ' },
    { id: '4', date: '2026-12-20', hours: 1, notes: 'Older' },
  ];
  Object.freeze(logs);
  const games = [game('resume', { status: 'Pick Up Later', playLogs: logs, genre: 'RPG' })];
  const [pick] = rankTonight(games, null, today, 75);
  assert.equal(pick.latestNote, 'At the gate');
  assert.equal(pick.latestNoteDate, '2026-12-21');
  assert.equal(pick.avgMinutes, 75);
  assert.equal(pick.game, games[0]);
  assert.deepEqual(getGameChemistry(games[0], games), createChemistryScorer(games)(games[0]));
});

test('batch scorer retains genre activity, completion rate and cross-library session length', () => {
  const target = game('target', { genre: 'RPG', playLogs: [{ id: 'a', date: today, hours: 1 }] });
  const completed = game('done', { genre: 'RPG', status: 'Completed', playLogs: [{ id: 'b', date: '2026-11-01', hours: 7 }] });
  const other = game('race', { genre: 'Racing', playLogs: [{ id: 'c', date: today, hours: 10 }] });
  const { factors } = createChemistryScorer([target, completed, other], new Date(2026, 11, 22))(target);
  assert.equal(factors.completionLikelihood, 50);
  assert.equal(factors.craving, 44);
  assert.equal(factors.sessionFit, 55);
});

test('only unfinished owned games can be picked, up to five', () => {
  const excluded = (['Wishlist', 'Completed', 'Abandoned'] as const).map(status => game(status, { status }));
  assert.deepEqual(rankTonight(excluded, planFor('Wishlist'), today, 90), []);
  assert.equal(rankTonight(Array.from({ length: 8 }, (_, i) => game(String(i))), null, today, 60).length, 5);
});

test('a deferred game becomes eligible on its local date and moves the queue forecast', () => {
  const from = '2026-12-25';
  const games = [game('later', {queuePosition:1, playNotBefore:from, expectedHours:7})];
  const plan = planFor('later');
  assert.equal(rankTonight(games, plan, today, 90).length, 0);
  assert.equal(rankTonight(games, null, from, 90).length, 1);
  assert.equal(withSessionProgress(plan, games, today).entries.length, 0);
  assert.equal(withSessionProgress(planFor('later', today, true), games, today).entries.length, 1);
  const week = buildWeek(games, games, today, 6, null);
  assert.deepEqual(week.entries.map(e => e.date), [from, '2026-12-26', '2026-12-27']);
  const options = weekOptions(plan, games, games, today);
  assert.equal(parseWeekDraft('[{"game":0,"reason":"Try it"}]', plan, options, games, today), null);
  const timeline = buildPlaythroughTimeline([...games, game('after')], 7, new Date(2026,11,22), games);
  assert.deepEqual(timeline[0].startDate, new Date(2026,11,25));
  assert.deepEqual(timeline[1].startDate, timeline[0].endDate);
});
