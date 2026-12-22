import assert from 'node:assert/strict';
import test from 'node:test';
import { coachSnapshot, coachQuestions, type CoachPlanning } from '../lib/coach-context';
import { parseDailyBrief } from '../lib/daily-brief';
import { parseFunctionCall } from '../lib/ai-actions';
import { entryKey, planTotals } from '../lib/weekly-plan-storage';
import { buildWeek, withSessionProgress } from '../lib/weekly-progress';
import type { Game } from '../lib/types';

const today = '2026-12-22';
const game: Game = {
  id: 'private-id', userId: 'private-user', name: 'Orbit', status: 'In Progress',
  hours: 200, rating: 8, price: 51, queuePosition: 1, notes: 'private-review',
  createdAt: today, updatedAt: today,
};
const planning: CoachPlanning = {
  view: 'today', today, picks: [], minutes: 45, weeklyHours: 6, plan: null,
  purchases: [], annualBudget: 350, yearSpent: 105,
};

test('Coach counts dated sessions and limits private context to the selected options', () => {
  const focus = { ...game, playLogs: [today, '2026-12-21', '2026-11-23', '2026-11-22', '2026-12-23']
    .map((date, i) => ({ id: String(i), date, hours: 1, notes: 'private-note-' + i })) };
  const context = { ...planning, focus };
  const snapshot = coachSnapshot([focus], context, false, false);
  assert.doesNotMatch(JSON.stringify(snapshot), /private-|annualBudget|yearSpent/);
  assert.equal(snapshot.activity.weekHours, 2);
  assert.equal(snapshot.activity.last30DaysHours, 3);
  const recap = coachSnapshot([focus], context, true, true);
  assert.equal(recap.budget?.estimatedLeftAfterPlans, 245);
  assert.equal(recap.focus?.notes?.length, 3);
  assert.doesNotMatch(JSON.stringify(recap), /private-note-[34]|private-review/);
  assert.match(coachQuestions(recap)[0], /notes/);
});

test('brief requires three bounded, nonempty suggestions', () => {
  const brief = { tonight: 'Play', queue: 'Finish', release: 'Wait' };
  assert.deepEqual(parseDailyBrief(JSON.stringify(brief)), brief);
  for (const release of [null, 42, ' ', 'x'.repeat(181)]) {
    assert.equal(parseDailyBrief(JSON.stringify({ ...brief, release })), null);
  }
  assert.equal(parseDailyBrief('Unavailable'), null);
});

test('Coach combines duplicate destinations before confirmation and keeps platforms distinct', () => {
  const action = parseFunctionCall('addGames', { games: [
    null, { name: 'Orbit', platform: 'PC', destination: 'queue' },
    { name: ' orbit ', platform: 'pc', destination: 'wishlist' },
    { name: 'Orbit', platform: 'Switch', destination: 'wishlist' },
  ] });
  assert.ok(action?.kind === 'addGames');
  assert.deepEqual(action.args.games.map(g => g.destination), ['both', 'wishlist']);
});

test('week reflects edited logs without storing automatic checks or crediting another slot', () => {
  const week = buildWeek([game], [game], today, 6, null);
  assert.equal(week.weekStart, '2026-12-21');
  assert.equal(week.weekEnd, '2026-12-27');
  assert.ok(week.entries.length > 1 && week.entries.every(e => e.date >= today));
  const slot = week.entries[0];
  const key = entryKey(slot);
  const played = (hours: number) => ({ ...game, playLogs: [{ id: '1', date: slot.date, hours }] });
  const done = withSessionProgress(week, [played(12)]);
  assert.equal(done.entryState[key].done, true);
  assert.equal(planTotals(done).actual, slot.plannedHours);
  const partial = played(slot.plannedHours / 2);
  assert.equal(withSessionProgress(week, [partial]).entryState[key].done, false);
  assert.deepEqual(week.entryState, {});
  const replanned = buildWeek([game], [partial], today, 4, week);
  assert.deepEqual(replanned.entries[0], slot);
  assert.ok(planTotals(replanned).planned <= 4.00001);
  assert.equal(new Set(replanned.entries.map(e => e.date)).size, replanned.entries.length);
});
