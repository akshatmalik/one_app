import test from 'node:test';
import assert from 'node:assert/strict';
import type { Game, GameRanking, RatingBattle } from '../lib/types';
import { cardRanks } from '../lib/card-rank';

test('Elo rivals and movement ignore deleted and unranked games and use the latest battle', () => {
  const games = ['a','b','c','d'].map(id => ({ id, name:id, genre:'RPG', status:'Completed', endDate:'2026-03-03' } as Game));
  const rankings = [1050, 1001, 1000, 1090, 1002].map((eloScore, i) =>
    ({ gameId: games[i]?.id ?? 'gone', eloScore, battlesCount:i === 3 ? 0 : 1 } as GameRanking));
  const battles = ['2026-03-02','2026-02-01'].map((battleDate,i) =>
    ({battleDate, winnerId:'a', loserId:'b', winnerEloChange:10+i, loserEloChange:-10-i} as RatingBattle));
  const ranks = cardRanks(games, rankings, battles);
  assert.equal(ranks.size, 3);
  assert.deepEqual(ranks.get('b'), {place:2, genrePlace:2, yearPlace:2, rival:'c', change:-10});
});
