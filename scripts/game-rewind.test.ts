// Run with node_modules/.bin/tsx --test scripts/game-rewind.test.ts
import { rewindSamples } from '../app/apps/game-analytics/data/rewind-samples';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getYearInReviewFullData } from '../app/apps/game-analytics/lib/calculations';
import type { Game, GameAward } from '../app/apps/game-analytics/lib/types';
import {
  awardChanges, categories, contenders, emptyDraft, GOTY, intermission,
  matchup, podium, results, wrapped, yearlyIds,
} from '../app/apps/game-analytics/lib/rewind';

const game = (name: string, hours: number): Game => ({
  id: name, name, price: 10, hours: 0, userId: 'fixture', rating: 7,
  status: 'In Progress', createdAt: '', updatedAt: '',
  playLogs: [{ id: name, date: '2025-01-04', hours }],
});
const a = game('Most played', 40);
const b = game('My favorite', 1);
const year = getYearInReviewFullData([a,b], 2025);
const cats = categories(year);
const goty = cats.find(c => c.id === GOTY)!;
const award = (periodKey: string, category: string, periodType: GameAward['periodType'] = 'year'): GameAward => ({
  id: category, category, periodKey, periodType, categoryLabel: category,
  categoryIcon: '', periodLabel: periodKey, awardedAt: '',
});

test('the year excludes games played in other years and puts GOTY last', () => {
  assert.equal(getYearInReviewFullData([a,b],2024).gamesPlayed.length, 0);
  assert.deepEqual(cats.map(c => c.id), yearlyIds);
  assert.equal(yearlyIds[yearlyIds.length-1], GOTY);
  assert.equal(cats.length, 10);
  assert.equal(intermission(year, 1)?.[1], a.name);
  assert.equal(intermission(year, 7), undefined);
});

test('memories and quarterly wins can elevate short games', () => {
  const memory = { [b.id]: { tags: ['Comfort'], note: '' } };
  const soulmate = cats.find(c => c.id === 'soulmate')!;
  assert.equal(contenders(year,soulmate,memory,[])[0].game.id, b.id);
  const data = getYearInReviewFullData([a,{...b, awards:[award('2025-Q1','game_of_quarter','quarter')]}],2025);
  assert.equal(contenders(data, goty, {}, [])[0].game.id, b.id);
});

test('moving an annual award preserves monthly, legacy and earlier awards', () => {
  const keep = [award('2024',GOTY), award('2025','legacy'), award('2025-01','game_of_month','month')];
  const changes = awardChanges([{...a, awards:[...keep,award('2025',GOTY)]}, b],2025,goty,b.id);
  assert.deepEqual(changes[0].changes.awards, keep);
  assert.equal(changes[1].changes.awards[0].category, GOTY);
  assert.equal(changes[1].id,b.id);
});

test('dilemmas never pair a title with itself and cannot overrule the player', () => {
  assert.deepEqual(matchup(['a'],[]), []);
  const votes: string[] = [];
  for (let i=0; i<4; i++) {
    const [left,right] = matchup(['a','b'],votes);
    assert.notEqual(left,right);
    votes.push(left);
  }
  assert.deepEqual(matchup(['a','b'],votes), []);
  assert.deepEqual(podium(['a','b','c'],votes,'b'), ['b','a','c']);
});

test('only unrewarded nominees count as snubs', () => {
  const prediction = { id: 'b', reason: 'stats', source: 'Stats' as const };
  const report = results({
    first:{winner:'a',ids:['a','b','c'],prediction},
    second:{winner:'b',ids:['b','c'],prediction},
  });
  assert.equal(report.matches,1);
  assert.deepEqual(report.snubs,[['c',2]]);
});

test('Wrapped distinguishes playtime from the crown and excludes private content', () => {
  const draft = emptyDraft();
  draft.letter = 'secret';
  draft.memories[a.id] = {tags:['Comfort'],note:'secret'};
  const slides = wrapped(year,{[GOTY]:b},draft);
  assert.ok(slides[0].rows.includes('Most played · ' + a.name));
  assert.ok(slides[0].rows.includes('🏆 GOTY · ' + b.name));
  assert.ok(!JSON.stringify(slides).includes('secret'));
});

test('sample mode fills the last full calendar year without future play or double counting', () => {
  const seed = rewindSamples(new Date(2027, 1, 3));
  const previous = getYearInReviewFullData(seed, 2026);
  assert.equal(previous.uniqueGames, 18);
  assert.ok(previous.monthBreakdown.every(month => month.hours > 0));
  assert.ok(previous.completedGames.length >= 8);
  assert.ok(previous.longestStreak >= 10);
  assert.ok(previous.totalSessions >= 250);
  assert.ok(previous.gamesPlayed.some(e=>e.game.playLogs?.some(l=>l.context==='couch-co-op')));
  assert.deepEqual([1,4,7].map(i=>!!intermission(previous,i)),[true,true,true]);
  const logs = seed.flatMap(g=>g.playLogs || []);
  assert.equal(new Set(logs.map(l=>l.id)).size,logs.length);
  assert.ok(seed.every(g=>g.hours===0 && g.datePurchased! <= '2027-02-03'));
  assert.ok(logs.every(l=>l.date <= '2027-02-03' && new Date(l.date).toISOString().startsWith(l.date)));
  assert.ok(getYearInReviewFullData(seed,2027).hasData);
});

test('a completed sample season includes four eligible quarter champions and fresh purchases', () => {
  const seed = rewindSamples(new Date(2026,11,31));
  for (const y of [2025,2026]) {
    const data = getYearInReviewFullData(seed,y);
    const qualified = data.gamesPlayed.filter(e => e.game.awards?.some(a=>a.periodKey.startsWith(y+'-Q')));
    assert.equal(qualified.length,4);
    assert.ok(data.gamesPurchased.length > 3);
    assert.ok(data.abandonedGames.length > 0);
    assert.equal(categories(data)[8].label,'The Long Haul');
  }
});
