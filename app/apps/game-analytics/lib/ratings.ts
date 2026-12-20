import type { Game } from './types';

type Score = Pick<Game, 'rating' | 'ratingConfirmed'>;
export type RatingFilter = 'all' | 'rated' | 'unrated' | 'review';

// Old versions saved 8 even when the player never touched the rating control.
export function needsRatingReview(game: Score) {
  return game.rating === 8 && !game.ratingConfirmed;
}

export function matchesRating(game: Score, filter: RatingFilter) {
  switch (filter) {
    case 'rated': return game.rating > 0;
    case 'unrated': return !game.rating;
    case 'review': return needsRatingReview(game);
    case 'all': return true;
  }
}

export function ratingSummary(games: Game[]) {
  const completed = games.filter(game => game.status === 'Completed');
  const pending = completed
    .filter(game => !game.rating || needsRatingReview(game))
    .sort((a, b) => (b.endDate || b.createdAt || '').localeCompare(a.endDate || a.createdAt || ''));
  const review = pending.filter(needsRatingReview).length;
  const unrated = pending.length - review;
  const coverage = completed.length ? Math.round(100 * (completed.length - unrated) / completed.length) : 0;
  return { pending, review, unrated, coverage, completed: completed.length };
}

export function ratingUpdate(rating: number) {
  return { rating, ratingConfirmed: rating > 0 };
}

export function averageRatingOf(games: Pick<Game, 'rating'>[]) {
  const rated = games.filter(g => g.rating > 0);
  return rated.length ? rated.reduce((sum, g) => sum + g.rating, 0) / rated.length : 0;
}

export function ratingLabel(rating: number) {
  return rating > 0 ? `${rating}/10` : 'Unrated';
}
