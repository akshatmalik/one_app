import type { GameWithMetrics } from '../hooks/useAnalytics';

type Match = (game: GameWithMetrics) => boolean;

const resumable: Match = g => ['In Progress', 'Not Started', 'Pick Up Later'].includes(g.status);

function remaining(g: GameWithMetrics) {
  return (g.expectedHours ?? 0) - g.totalHours;
}

/** Compile once per query. Unrecognized words remain literal search terms. */
export function compileShelf(query: string, today: string) {
  const conditions: { label: string; match: Match }[] = [];
  let text = query.toLowerCase().replace(/[’']/g, '').replace(/[,?!]/g, ' ').replace(/\s+/g, ' ').trim();
  const take = (pattern: RegExp, label: string, match: Match) => {
    if (pattern.test(text)) {
      conditions.push({ label, match });
      text = text.replace(pattern, ' ');
    }
  };

  const idle = /\b(?:havent played (?:in|for)|not played (?:in|for)|untouched for|away for|last played over) (\d+) days?\b/;
  const age = text.match(idle);
  if (age) {
    const days = Number(age[1]);
    const cutoff = Date.parse(today) - days * 86_400_000;
    take(idle,
      `Away ≥ ${days}d`, g => !!g.playLogs?.length && g.playLogs.every(log => Date.parse(log.date) <= cutoff));
  }

  const time = /\b(played )?(under|less than|at most|up to|over|more than|at least) (\d+(?:\.\d+)?)\s*(?:hours?|hrs?|h)\b(?: (played|left|remaining|to finish))?/;
  const duration = text.match(time);
  if (duration) {
    text = text.replace(/\bfinish (?:in|within)\b/, ' ');
    const [, prefix, relation, amount, suffix] = duration;
    const limit = Number(amount);
    const played = !!prefix || suffix === 'played';
    const above = relation === 'over' || relation === 'more than' || relation === 'at least';
    const inclusive = ['at most', 'up to', 'at least'].includes(relation);
    take(time, `${relation} ${limit}h ${played ? 'played' : 'left'}`, g => {
      const hours = played ? g.totalHours : remaining(g);
      if (!played && (!resumable(g) || hours <= 0)) return false;
      return (inclusive && hours === limit) || (above ? hours > limit : hours < limit);
    });
  }

  const score = /\b(?:rated |rating |score )?(?:at least )?(10|\d(?:\.\d+)?)(?:\+|\/10| or higher| and up)/;
  const rating = text.match(score);
  if (rating) take(score, `Rating ≥ ${rating[1]}`, g => g.rating >= Number(rating[1]));
  const minimum = /\b(?:rated|rating|score) (?:at least |above |over )?(10|\d(?:\.\d+)?)\b/;
  const minRating = text.match(minimum);
  if (minRating) {
    const strict = /above|over/.test(minRating[0]);
    const value = Number(minRating[1]);
    take(minimum, `Rating ${strict ? '>' : '≥'} ${value}`, g => strict ? g.rating > value : g.rating >= value);
  }
  take(/\bhighly rated\b/, 'Rating ≥ 8', g => g.rating >= 8);
  take(/\b(?:unrated|not rated|without a rating)\b/, 'Unrated', g => !g.rating);
  take(/\b(?:short|quick wins?|finish this weekend)\b/, '≤ 5h left', g => resumable(g) && remaining(g) > 0 && remaining(g) <= 5);
  take(/\b(?:unplayed|never played|not started|havent started)\b/, 'Unplayed', g => g.status === 'Not Started' && !g.totalHours);
  take(/\b(?:in progress|currently playing|playing)\b/, 'Playing', g => g.status === 'In Progress');
  take(/\b(?:paused|pick up later)\b/, 'Paused', g => g.status === 'Pick Up Later');
  take(/\b(?:unfinished|backlog|not finished)\b/, 'Unfinished', resumable);
  take(/\b(?:finished|completed|beat)\b/, 'Completed', g => g.status === 'Completed');
  take(/\b(?:dropped|abandoned|dnf)\b/, 'Abandoned', g => g.status === 'Abandoned');
  take(/\b(?:owned|i own|already own)\b/, 'Owned', g => g.status !== 'Wishlist');
  take(/\bwish\s?list\b/, 'Wishlist', g => g.status === 'Wishlist');
  take(/\b(?:queued|up next)\b/, 'Up Next', g => g.queuePosition != null);
  take(/\b(?:favorites?|favourites?|special)\b/, 'Special', g => !!g.isSpecial);
  take(/\b(?:free|claimed)\b/, 'Free', g => !!g.acquiredFree);
  take(/\b(?:ps plus|playstation plus)\b|\bps\+/, 'PS Plus', g => g.subscriptionSource === 'PS Plus');
  take(/\bgame pass\b/, 'Game Pass', g => g.subscriptionSource === 'Game Pass');
  take(/\b(?:co-op|coop)\b/, 'Played co-op', g => !!g.playLogs?.some(log => log.context === 'co-op' || log.context === 'couch-co-op'));

  const words = text.replace(/\b(show|find|give|me|my|i|can|to|the|a|an|games?|that|which|are|in|on|with|and|from|for|please)\b/g, ' ')
    .replace(/\b(j?rpg|shooter|platformer|roguelike|puzzle)s\b/g, '$1').trim().split(/\s+/).filter(Boolean);
  if (words.length) {
    conditions.push({ label: words.join(' '), match: g => {
      const fields = [g.name, g.genre, g.platform, g.franchise, g.purchaseSource, g.subscriptionSource].join(' ').toLowerCase();
      return words.every(word => fields.includes(word));
    } });
  }
  return {
    labels: conditions.map(c => c.label),
    match: (game: GameWithMetrics) => conditions.every(c => c.match(game)),
  };
}

export function readPins(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return [...new Set(parsed.filter((q): q is string => typeof q === 'string' && !!q.trim() && q.length <= 160))];
  } catch {
    return [];
  }
}
