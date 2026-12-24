import type { Game, GameRanking, RatingBattle } from './types';

export interface CardRank {
  place: number;
  genrePlace?: number;
  yearPlace?: number;
  rival?: string;
  change?: number;
}

export function cardRanks(games: Game[], rankings: GameRanking[], battles: RatingBattle[]) {
  const owned = new Map(games.filter(g => g.status !== 'Wishlist').map(g => [g.id, g]));
  const sorted = rankings.filter(r => r.battlesCount && owned.has(r.gameId)).sort((a,b) => b.eloScore - a.eloScore);
  const last = new Map<string, { date: string; change: number }>();
  for (const battle of battles) {
    function record(id: string, change: number) {
      if ((last.get(id)?.date ?? '') < battle.battleDate) last.set(id, {date:battle.battleDate, change});
    }
    record(battle.winnerId, battle.winnerEloChange);
    record(battle.loserId, battle.loserEloChange);
  }
  const groups = new Map<string, number>();
  function position(key: string) {
    const n = (groups.get(key) ?? 0) + 1;
    groups.set(key, n);
    return n;
  }
  const result = new Map<string, CardRank>();
  sorted.forEach((row, i) => {
    const game = owned.get(row.gameId)!;
    const above = sorted[i - 1], below = sorted[i + 1];
    const rival = !above || (below && row.eloScore - below.eloScore < above.eloScore - row.eloScore) ? below : above;
    result.set(row.gameId, {
      place: i + 1,
      rival: rival && owned.get(rival.gameId)?.name,
      change: last.get(row.gameId)?.change,
      genrePlace: game.genre ? position('genre:' + game.genre) : undefined,
      yearPlace: game.status === 'Completed' && game.endDate ? position('year:' + game.endDate.slice(0,4)) : undefined,
    });
  });
  return result;
}
