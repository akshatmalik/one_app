import type { Game, GameAward, GameRanking } from './types';
import type { YearInReviewFullData } from './calculations';

export type Entry = YearInReviewFullData['gamesPlayed'][number];
export type Memory = { tags: string[]; note: string };
export type Memories = Record<string, Memory>;
export type Category = { id: string; label: string; icon: string; prompt: string; tag: string };
export const GOTY = 'game_of_year';

function category(id: string, label: string, icon: string, prompt: string, tag: string): Category {
  return { id, label, icon, prompt, tag };
}

const main = [
  category('hidden_gem', 'Hidden Treasure', '💎', 'Which game deserves a bigger audience?', 'Underrated'),
  category('biggest_surprise', 'Biggest Surprise', '🎢', 'Which game shattered your expectations?', 'Surprise'),
  category('obsession', 'The Obsession', '⚡', 'Which game followed you away from the screen?', 'Obsessed'),
  category('escape', 'Best Escape', '🌌', 'Which world would you disappear into again?', 'Escape'),
  category('comeback', 'The Comeback', '🔥', 'Which game won you back after a break?', 'Rediscovered'),
  category('heartbreaker', 'The Heartbreaker', '💔', 'Which game had everything going for it, then let you down?', 'Letdown'),
  category('moment', 'The Moment', '🎬', 'Which single scene or session will you still remember in ten years?', 'Unforgettable'),
  category('soulmate', 'The Soulmate', '💛', 'Which game felt like it was made for you?', 'Comfort'),
];
const finale = category(GOTY, 'Game of the Year', '🏆', 'Which game defined your year?', 'GOTY contender');
export const tags = [...main.map(c => c.tag), finale.tag, 'Made me cry', 'With friends', 'Would replay'];
export const yearlyIds = [...main.map(c => c.id), 'wildcard', GOTY];

function months(e: Entry, year: number) {
  return new Set(e.game.playLogs?.filter(l => l.date.startsWith(year + '-')).map(l => l.date.slice(0, 7))).size;
}

export function categories(data: YearInReviewFullData) {
  const games = data.gamesPlayed;
  const wildcard = games.some(g => months(g, data.year) >= 6)
    ? category('wildcard', 'The Long Haul', '📅', 'Six months or more with one title. Which game kept calling you back?', 'Comfort')
    : games.some(g => g.sessions >= 10)
      ? category('wildcard', 'The Ritual', '🔁', 'Ten sessions and counting. Which game became a habit?', 'Obsessed')
      : category('wildcard', 'Encore', '🎟️', 'If you could replay one night from this year, which game would you load?', 'Would replay');
  const previous = games.flatMap(e => e.game.awards || []).find(a =>
    a.periodType === 'year' && a.periodKey === String(data.year) && a.category === 'wildcard');
  if (previous && previous.categoryLabel !== wildcard.label) {
    wildcard.label = previous.categoryLabel;
    wildcard.icon = previous.categoryIcon;
    wildcard.prompt = 'Which game deserves this year’s special recognition?';
  }
  return [...main, wildcard, finale];
}

export function seasonWins(game: Game, year: number) {
  return (game.awards || []).filter(a => a.periodKey.startsWith(year + '-') &&
    (a.periodType === 'quarter' || a.periodType === 'month'));
}

function returned(e: Entry, year: number) {
  const dates = (e.game.playLogs || []).filter(l => l.date.slice(0, 4) <= String(year)).map(l => l.date).sort();
  return dates.some((d, i) => i > 0 && d.startsWith(year + '-') && Date.parse(d) - Date.parse(dates[i - 1]) >= 30 * 86400000);
}

export function contenders(data: YearInReviewFullData, cat: Category, memories: Memories, rankings: GameRanking[]) {
  const elo = new Map(rankings.map(r => [r.gameId, r.eloScore]));
  const score = (e: Entry) => {
    const { game, sessions, hours } = e;
    const m = memories[game.id];
    const tagged = m?.tags.includes(cat.tag) ? 1000 : 0;
    const wins = seasonWins(game, data.year);
    const love = game.rating + Math.log1p(hours);
    switch (cat.id) {
      case 'comeback': return tagged + (returned(e, data.year) ? 100 : 0) + love;
      case 'moment': return tagged + (m?.note ? 100 : 0) + love +
        (game.playLogs || []).filter(l => l.date.startsWith(data.year + '-') && l.notes && l.mood === 'great').length * 5;
      case 'heartbreaker': return tagged + (game.rating ? 11 - game.rating : 0);
      case 'hidden_gem': return tagged + game.rating - Math.log1p(hours) / 2;
      case 'biggest_surprise': return tagged + game.rating + (game.price > 0 && game.price < 15 ? 4 : 0) + (game.isSpecial ? 5 : 0);
      case 'escape': return tagged + love + (game.playLogs || []).filter(l => l.date.startsWith(data.year + '-') && (l.vibe === 'exploration' || l.vibe === 'wind-down')).length;
      case 'obsession': return tagged + sessions + Math.log1p(hours);
      case 'wildcard': return tagged + (cat.label === 'The Long Haul' ? months(e, data.year) : sessions);
      case GOTY: return tagged + love + wins.length + ((elo.get(game.id) ?? 1000) - 1000) / 100;
      default: return tagged + love;
    }
  };
  const sorted = data.gamesPlayed.map(entry => ({ entry, score: score(entry) }))
    .sort((a,b) => b.score - a.score).map(s => s.entry);
  if (cat.id !== GOTY) return sorted;
  const qualified = sorted.filter(e => seasonWins(e.game, data.year).some(a => a.periodType === 'quarter'));
  return Array.from(new Set([...qualified, ...sorted]));
}

export const dilemmas = [
  'Whose story would you erase from memory to experience again?',
  'Which would you recommend to your closest friend?',
  'Which will you remember ten years from now?',
  'If both sequels launched tomorrow, which would you play first?',
];

export function matchup(ids: string[], votes: string[]) {
  if (ids.length < 2 || votes.length >= dilemmas.length) return [];
  const defending = votes[votes.length - 1] || ids[0];
  const challenger = (votes.length + 1) % ids.length;
  return [defending, ids[challenger] === defending ? ids[(challenger + 1) % ids.length] : ids[challenger]];
}

export function podium(ids: string[], votes: string[], winner?: string) {
  const score = (id: string) => votes.filter(x => x === id).length;
  const ranked = [...ids].sort((a,b) => score(b) - score(a));
  return (winner ? [winner, ...ranked.filter(id => id !== winner)] : ranked).slice(0, 3);
}

export type Prediction = { id: string; reason: string; source: 'Gemini' | 'Stats' };
export type Ballot = { ids: string[]; prediction: Prediction; winner: string; places?: string[] };
export type Ballots = Record<string, Ballot>;

export function results(ballots: Ballots) {
  const rounds = Object.values(ballots);
  const wins = new Set(rounds.map(b => b.winner));
  const counts = new Map<string, number>();
  for (const b of rounds) for (const id of b.ids) {
    if (!wins.has(id)) counts.set(id, (counts.get(id) || 0) + 1);
  }
  const snubs = Array.from(counts).sort((a,b) => b[1] - a[1]);
  const matches = rounds.filter(b => b.winner === b.prediction.id).length;
  return { matches, total: rounds.length, snubs };
}

// A re-vote replaces only this slot. Preserve old categories and every other period.
export function awardChanges(games: Game[], year: number, cat: Category, winner: string) {
  const key = String(year);
  const award: GameAward = {
    id: crypto.randomUUID(), periodType: 'year', periodKey: key, periodLabel: key,
    category: cat.id, categoryLabel: cat.label, categoryIcon: cat.icon, awardedAt: new Date().toISOString(),
  };
  return games.flatMap(g => {
    const awards = (g.awards || []).filter(a => !(a.periodType === 'year' && a.periodKey === key && a.category === cat.id));
    if (g.id === winner) awards.push(award);
    else if (awards.length === (g.awards || []).length) return [];
    return [{ id: g.id, changes: { awards } }];
  });
}

export function intermission(data: YearInReviewFullData, index: number) {
  const paid = data.gamesPlayed.filter(e => e.hours > 0 && e.game.price > 0 && !e.game.acquiredFree);
  const deal = paid.sort((a,b) => a.game.price/a.hours - b.game.price/b.hours)[0];
  const backlog = data.gamesPurchased.filter(p => p.price > 0 && !p.game.acquiredFree && !data.gamesPlayed.some(e => e.game.id === p.game.id))
    .sort((a,b) => b.price - a.price)[0];
  const longest = data.longestSession;
  if (index === 1 && deal) return ['Best Deal of My Life', deal.game.name, '$' + (deal.game.price/deal.hours).toFixed(2) + ' per hour logged this year. Your wallet would like to thank the academy.'];
  if (index === 4 && longest) return ['Just One More', longest.gameName, longest.hours.toFixed(1) + ' hours in a single session on ' + longest.date.slice(0,10) + '. The pause button took the day off.'];
  if (index === 7 && backlog) return ['Backlog Cemetery', backlog.game.name, '$' + backlog.price.toFixed(2) + ' spent this year. Zero sessions logged. Still waiting for opening night.'];
}

export type Slide = { label: string; title: string; detail: string; rows: string[] };
export type Draft = {
  memories: Memories;
  ballots: Ballots;
  letter: string;
  caption: string;
  archive?: Slide[];
  skipped: string[];
  round?: { category: string; ids: string[]; prediction: Prediction; votes: string[] };
};

export function emptyDraft(): Draft {
  return { memories: {}, ballots: {}, letter: '', caption: '', skipped: [] };
}

export function wrapped(data: YearInReviewFullData, winners: Record<string, Game>, draft: Draft) {
  const { year, gamesPlayed, totalHours, daysActive, totalSessions, topGame, topGenre } = data;
  const slides: Slide[] = [{
    label: 'Game Rewind', title: draft.caption || 'My year in games', detail: year + ' · ' + count(daysActive, 'day') + ' played',
    rows: [count(gamesPlayed.length, 'game'), totalHours.toFixed(1) + ' hours', count(totalSessions, 'session'),
      'Most played · ' + topGame?.game.name, ...(topGenre ? ['Top genre · ' + topGenre] : []),
      ...(winners[GOTY] ? ['🏆 GOTY · ' + winners[GOTY].name] : [])],
  }, {
    label: 'On repeat', title: 'Most played', detail: 'Ranked by hours logged in ' + year,
    rows: gamesPlayed.slice(0,5).map(e => e.game.name + ' · ' + e.hours.toFixed(1) + 'h'),
  }];
  if (data.peakMonth && data.longestSession) {
    slides.push({ label:'Personal records', title:'Just one more', detail:'My longest runs of ' + year, rows:[
      'Biggest month · ' + data.peakMonth.monthLabel + ' · ' + +data.peakMonth.hours.toFixed(1) + 'h',
      'Longest streak · ' + count(data.longestStreak, 'day'),
      'Marathon · ' + data.longestSession.gameName + ' · ' + +data.longestSession.hours.toFixed(1) + 'h',
    ] });
  }
  const memories = gamesPlayed.flatMap(({game}) => {
    const tag = draft.memories[game.id]?.tags[0];
    return tag ? [tag + ' · ' + game.name] : [];
  });
  if (memories.length) slides.push({ label: 'Memory lane', title: 'What stayed with me', detail: 'My picks', rows: memories.slice(0,5) });
  const awards = [...categories(data), honorary].filter(c => winners[c.id] && c.id !== GOTY);
  for (let i=0; i<awards.length; i+=5) {
    slides.push({ label: 'Awards Night', title: 'The winners', detail: String(year),
      rows: awards.slice(i,i+5).map(c => (winners[c.id].awards?.find(a => a.category === c.id && a.periodKey === String(year))?.categoryLabel || c.label) + ' · ' + winners[c.id].name) });
  }
  const winner = winners[GOTY];
  if (winner) slides.push({ label: 'Game of the Year', title: winner.name, detail: 'My podium',
    rows: (draft.ballots[GOTY]?.winner === winner.id ? draft.ballots[GOTY].places || [winner.id] : [winner.id])
      .map((id,i) => ['Gold','Silver','Bronze'][i] + ' · ' + (gamesPlayed.find(e => e.game.id === id)?.game.name || 'Archived game')) });
  return slides;
}

export const honorary = category('honorary', 'Honorary Award', '🎖️', 'Which snub deserves a second chance?', '');
export const championsAward = category('champions', 'Champion of Champions', '👑', 'Which of the last five champions stands above the rest?', '');

export function count(n: number, unit: string) {
  return n + ' ' + unit + (n === 1 ? '' : 's');
}
