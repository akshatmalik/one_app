import test from 'node:test';
import assert from 'node:assert/strict';
import type { Game } from '../app/apps/game-analytics/lib/types';
import { matchesRating, needsRatingReview, ratingSummary, ratingUpdate } from '../app/apps/game-analytics/lib/ratings';
import { calculateSummary, buildTasteProfile, getLibraryRank } from '../app/apps/game-analytics/lib/calculations';
import { exportAsCSV, exportAsJSON } from '../app/apps/game-analytics/lib/export-service';
import { parseImportContent } from '../app/apps/game-analytics/lib/import-service';

function game(id: string, fields: Partial<Game> = {}): Game {
  return {
    id, name: id, userId: 'test', price: 15, hours: 3, rating: 0, genre: 'Puzzle',
    status: 'Completed', createdAt: '2025-01-01', updatedAt: '2025-01-01', ...fields,
  };
}

test('the dashboard combines unrated completions and possible defaults, newest first', () => {
  const old = game('old', { rating: 8 });
  const recent = game('recent', { endDate: '2025-04-01' });
  const games = [old, game('playing', { status: 'In Progress', rating: 8 }), recent,
    game('confirmed', ratingUpdate(8)), game('other', { rating: 9 }),
    game('fraction', { rating: 8.1 }), game('abandoned', { status: 'Abandoned' })];
  assert.deepEqual(ratingSummary(games), {
    completed: 5, coverage: 80, unrated: 1, review: 1, pending: [recent, old],
  });
  assert.deepEqual(games.filter(g => matchesRating(g, 'review')), [old, games[1]]);
  assert.ok(matchesRating(old, 'rated'));
  assert.ok(matchesRating(recent, 'unrated'));
  assert.equal(ratingSummary([]).coverage, 0);
});

test('keeping an 8 retires the reminder and clearing it moves it to unrated', () => {
  const old = game('old', { rating: 8 });
  const edited = { ...old, notes: 'Edited' };
  assert.ok(needsRatingReview(edited));
  const kept = { ...old, ...ratingUpdate(8) };
  assert.equal(ratingSummary([kept]).pending.length, 0);
  assert.equal(ratingSummary([{ ...old, ...ratingUpdate(8.4) }]).pending.length, 0);
  const cleared = ratingSummary([{ ...kept, ...ratingUpdate(0) }]);
  assert.equal(cleared.review, 0);
  assert.equal(cleared.unrated, 1);
});

test('old 8s count in analytics and unrated games do not skew scores', () => {
  const unrated = game('unrated');
  const games = [game('legacy', { rating: 8 }), unrated, game('new', ratingUpdate(9))];
  assert.equal(calculateSummary(games).averageRating, 8.5);
  assert.equal(calculateSummary([unrated]).highestRated, null);
  assert.equal(getLibraryRank(unrated, games, 'rating').rank, 0);
  assert.equal(getLibraryRank(games[0], games, 'rating').total, 2);
  assert.equal(buildTasteProfile(games).avgRating, 8.5);
  assert.equal(buildTasteProfile(games).favoriteGenreDetails[0].avgRating, 8.5);
  assert.deepEqual(buildTasteProfile([unrated]).avoidGenres, []);
});

test('CSV and JSON round trips distinguish legacy and confirmed eights', () => {
  const games = [game('legacy', { rating: 8 }), game('confirmed', ratingUpdate(8)), game('unrated')];
  for (const [name, contents] of [['games.csv', exportAsCSV(games)], ['games.json', exportAsJSON(games)]]) {
    const rows = parseImportContent(contents, name, []).rows;
    assert.deepEqual(rows.map(row => needsRatingReview(row.data)), [true, false, false]);
    assert.deepEqual(rows.map(row => row.data.rating), [8, 8, 0]);
  }
});
