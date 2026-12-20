// Run with node_modules/.bin/tsx --test scripts/game-rewind.test.ts
import { comparisonSamples, rewindSamples } from '../app/apps/game-analytics/data/rewind-samples';
import { fullRewind } from '../app/apps/game-analytics/lib/full-rewind';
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
  const previous = getYearInReviewFullData(seed, 2026, new Date(2027,1,3));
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
    const data = getYearInReviewFullData(seed,y,new Date(2026,11,31));
    const qualified = data.gamesPlayed.filter(e => e.game.awards?.some(a=>a.periodKey.startsWith(y+'-Q')));
    assert.equal(qualified.length,4);
    assert.ok(data.gamesPurchased.length > 3);
    assert.ok(data.abandonedGames.length > 0);
    assert.equal(categories(data)[8].label,'The Long Haul');
  }
});

test('a leap year aggregates multiple sessions per day and never shifts a calendar date', () => {
  const g = game('Leap', 1);
  g.playLogs = [
    { id:'1', date:'2024-02-29', hours:1.25 },
    { id:'2', date:'2024-02-29T23:00:00Z', hours:2 },
    { id:'3', date:'2024-03-01', hours:1 },
  ];
  const data = getYearInReviewFullData([g],2024);
  const stats = fullRewind(data,[g]);
  assert.equal(stats.days.length,366);
  assert.equal(stats.peak.date,'2024-02-29');
  assert.equal(stats.peak.weekday,4);
  assert.equal(stats.peak.hours,3.25);
  assert.equal(stats.peak.games.length,1);
  assert.equal(data.hoursPerDay,4.25/366);
  assert.equal(data.longestStreak,2);
  assert.equal(stats.eras[0].share,100);
  assert.equal(stats.questions.length,0);
});

test('a tied score keeps the leader until an actual overtake', () => {
  const one=game('First',2);
  const two=game('Second',2);
  two.playLogs = [{id:'1',date:'2025-01-05',hours:2},{id:'2',date:'2025-01-07',hours:1}];
  const games=[two,one];
  const stats=fullRewind(getYearInReviewFullData(games,2025),games);
  assert.equal(stats.race[4].ranks[0].game,one);
  assert.equal(stats.race[4].leadChanges,0);
  assert.equal(stats.race[6].ranks[0].game,two);
  assert.equal(stats.race[6].leadChanges,1);
  assert.equal(stats.race[364].ranks[0].hours,3);
  assert.ok(!stats.questions.some(q=>q.prompt.includes('day')));
});

test('compares through today in both years, using only in-year hours and actual prices', () => {
  const paid = game('Paid',2);
  paid.datePurchased='2025-01-02';
  paid.playLogs!.push(
    {id:'past',date:'2024-01-04',hours:1,notes:'wrong year'},
    {id:'late',date:'2024-01-06',hours:100},
    {id:'future',date:'2025-01-06',hours:7,notes:'too early'},
  );
  const free = {...game('Gift',40),datePurchased:'2025-01-03',acquiredFree:true};
  const games=[paid,free,{...game('Wish',99), status:'Wishlist' as const}];
  const today=new Date(2025,0,5);
  const data=getYearInReviewFullData(games,2025,today);
  const stats=fullRewind(data,games,{},today);
  assert.equal(stats.comparison.through,'Jan 5');
  assert.equal(data.vsLastYear.hoursDiff,41);
  assert.equal(data.vsLastYear.sessionsDiff,1);
  assert.equal(data.totalSpent,10);
  assert.equal(data.bestValueGame?.costPerHour,5);
  assert.equal(stats.race.length,5);
  assert.equal(data.hoursPerDay,42/5);
  assert.equal(stats.moments.length,0);
  assert.equal(stats.eras.length,0);
});

test('demo produces three distinct eras, a playable quiz and matching race totals', () => {
  const games=[...rewindSamples(new Date(2026,11,31)), ...comparisonSamples(2024)];
  const data=getYearInReviewFullData(games,2025);
  const stats=fullRewind(data,games);
  assert.equal(stats.comparison.previous.played,12);
  assert.equal(stats.comparison.current.hours,data.totalHours);
  assert.equal(stats.eras.length,3);
  assert.equal(new Set(stats.eras.map(r=>r.game.id)).size,3);
  assert.ok(stats.eras.every((r,i)=>r.share>=50 && (!i || stats.eras[i-1].to<r.from)));
  assert.equal(stats.questions.length,3);
  assert.ok(stats.questions.every(q=>q.options.includes(q.correct) && q.options.length>=2));
  assert.equal(stats.race[364].ranks[0].hours,data.topGame?.hours);
  assert.equal(stats.days.reduce((n,d)=>n+d.hours,0),data.totalHours);
  assert.ok(stats.dna.every(row=>row.score>=0 && row.score<=100));
  const custom=fullRewind(data,games,{[data.topGame!.game.id]:{note:'my note',tags:[]}});
  assert.equal(custom.moments[0].text,'my note');
  assert.deepEqual(custom.questions,stats.questions);
});
