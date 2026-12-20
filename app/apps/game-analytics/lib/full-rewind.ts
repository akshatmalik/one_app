import type { YearInReviewFullData } from './calculations';
import type { Game, PlayLog } from './types';
import type { Memories } from './rewind';

type Year = YearInReviewFullData;
type Totals = { game: Game; hours: number };
type Day = { date: string; hours: number; games: Totals[]; weekday: number };
type Run = Totals & { from: string; to: string; share: number };
type Flashback = { game: Game; text: string; date: string };
type Question = { prompt: string; options: string[]; correct: string; detail: string };

export const hoursLabel = (hours: number) => +hours.toFixed(2) + 'h';
export const shortDate = (iso: string) => new Date(iso).toLocaleDateString('en-US', {
  timeZone: 'UTC', month: 'short', day: 'numeric',
});
const pct = (part: number, total: number) => total ? Math.round(100 * part / total) : 0;
const byHours = (a: {hours:number}, b: {hours:number}) => b.hours - a.hours;

function calendar(year: number, logs: Map<string, Map<Game, number>>) {
  // Treat YYYY-MM-DD as a calendar key, independent of browser zone and DST.
  const days: Day[] = [];
  for (let t = Date.UTC(year,0,1); t < Date.UTC(year+1,0,1); t += 86400000) {
    const dt = new Date(t);
    const date = dt.toISOString().slice(0,10);
    const games = Array.from(logs.get(date) || [], ([game,hours]) => ({game,hours})).sort(byHours);
    days.push({date, weekday:dt.getUTCDay(), games, hours:games.reduce((n,g)=>n+g.hours,0)});
  }
  return days;
}

function standings(days: Day[]) {
  const cumulative = new Map<Game, number>();
  let leadChanges = 0;
  let leader: Game | undefined;
  return days.map(day => {
    for (const {game,hours} of day.games) cumulative.set(game,(cumulative.get(game)||0)+hours);
    const ranks = Array.from(cumulative, ([game,hours]) => ({game,hours})).sort(byHours);
    // A tie is not an overtake. Keep the reigning leader first.
    if (leader && ranks[0]?.game !== leader) {
      if (ranks[0].hours === cumulative.get(leader)) {
        const i = ranks.findIndex(r=>r.game===leader);
        ranks.unshift(...ranks.splice(i,1));
      } else leadChanges++;
    }
    leader = ranks[0]?.game;
    return { date:day.date, ranks:ranks.slice(0,5), leadChanges };
  });
}

function bestRuns(days: Day[]) {
  const candidates: Run[] = [];
  // Select distinct titles and non-overlapping seven-day windows.
  for (let start=0; start+7<=days.length; start++) {
    const totals = new Map<Game,number>();
    const active = new Map<Game,number>();
    let all = 0;
    for (const day of days.slice(start,start+7)) {
      all+=day.hours;
      for (const {game,hours} of day.games) {
        totals.set(game,(totals.get(game)||0)+hours);
        active.set(game,(active.get(game)||0)+1);
      }
    }
    for (const [game,hours] of totals) {
      if (hours >= 3 && (active.get(game)||0) >= 2 && hours >= all/2) {
        candidates.push({game,hours,from:days[start].date,to:days[start+6].date,share:pct(hours,all)});
      }
    }
  }
  const picked: Run[] = [];
  for (const run of candidates.sort(byHours)) {
    if (picked.every(r => r.game!==run.game && (r.to<run.from || run.to<r.from))) picked.push(run);
    if (picked.length===3) break;
  }
  return picked.sort((a,b)=>a.from.localeCompare(b.from));
}

export function yearCutoff(year:number,today:Date) {
  return year === today.getFullYear() ? String(today.getMonth()+1).padStart(2,'0') + '-' + String(today.getDate()).padStart(2,'0') : '12-31';
}

export function yearComparison(games: Game[], year: number, today: Date) {
  const cutoff = yearCutoff(year,today);
  function summarize(y:number) {
    const within = (d?:string) => d?.startsWith(y+'-') && d.slice(5,10)<=cutoff;
    let hours=0, sessions=0, finished=0, spent=0, played=0;
    const days=new Set<string>();
    for(const g of games) {
      if (g.status==='Wishlist') continue;
      if (g.status==='Completed' && within(g.endDate)) finished++;
      if (within(g.datePurchased) && !g.acquiredFree) spent+=g.price;
      const logs=(g.playLogs || []).filter(l=>within(l.date));
      if (logs.length) played++;
      for(const l of logs) { hours+=l.hours; sessions++; days.add(l.date.slice(0,10)); }
    }
    return {hours,sessions,finished,spent,played,days:days.size};
  }
  return {previous:summarize(year-1),current:summarize(year),through:cutoff!=='12-31' ? shortDate(year+'-'+cutoff) : null};
}

function predictions(entries:(Totals & {months:number})[], days:Day[]) {
  const questions: Question[]=[];
  const options = (names:string[],answer:string) => Array.from(new Set([answer,...names])).slice(0,3).sort();
  const pairs=entries.slice(1).map((b,i)=>({a:entries[i],b,diff:entries[i].hours-b.hours}))
    .filter(p=>p.diff>=1/60 && p.a.game.name!==p.b.game.name).sort((a,b)=>a.diff-b.diff);
  if (pairs.length) {
    const {a,b,diff}=pairs[0];
    questions.push({prompt:'Which game edged ahead on playtime?',options:[b.game.name,a.game.name].sort(),correct:a.game.name,
      detail:hoursLabel(a.hours)+' vs '+hoursLabel(b.hours)+' · a gap of '+Math.round(diff*60)+' minutes.'});
  }
  const starts=[...entries].sort((a,b)=>b.months-a.months);
  if (starts.length>=2 && starts[0].months>starts[1].months) {
    const g=starts[0];
    questions.push({prompt:'Which game did you play in the most months?',correct:g.game.name,
      options:options(entries.map(e=>e.game.name),g.game.name),detail:hoursLabel(g.hours)+' spread across '+g.months+' months.'});
  }
  const busiest=days.filter(d=>d.hours>0).sort(byHours);
  if (busiest.length>=3 && busiest[0].hours>busiest[1].hours) {
    const day=busiest[0];
    questions.push({prompt:'Which day had the most gaming hours?',correct:shortDate(day.date),
      options:options(busiest.slice(0,3).map(d=>shortDate(d.date)),shortDate(day.date)),detail:hoursLabel(day.hours)+' · '+day.games.map(e=>e.game.name).join(', ')});
  }
  return questions.filter(q=>q.options.length>1);
}

export function fullRewind(data: Year, games: Game[], memories:Memories={}, today=new Date()) {
  const {year,gamesPlayed:entries}=data;
  const cutoff=year+'-'+yearCutoff(year,today);
  const logs = new Map<string,Map<Game,number>>();
  const moments: Flashback[]=[];
  const sessions: PlayLog[]=[];
  const records=entries.map(e=>{
    const game=e.game;
    const played=(game.playLogs || []).filter(l=>l.date.startsWith(year+'-') && l.date.slice(0,10)<=cutoff).sort((a,b)=>a.date.localeCompare(b.date));
    const privateNote=memories[game.id]?.note?.trim();
    if (privateNote) moments.push({game,text:privateNote,date:''});
    for (const log of played) {
      const date=log.date.slice(0,10);
      const bucket=logs.get(date) || new Map<Game,number>();
      bucket.set(game,(bucket.get(game)||0)+log.hours);
      logs.set(date,bucket);
      sessions.push(log);
    }
    const memory=[...played].reverse().find(l=>l.notes?.trim());
    if (!privateNote && memory) moments.push({game,text:memory.notes!.trim(),date:memory.date.slice(0,10)});
    const moods=played.filter(l=>l.mood);
    return {...e,months:new Set(played.map(l=>l.date.slice(0,7))).size,
      great:moods.filter(l=>l.mood==='great').length, tagged:moods.length};
  });
  const days=calendar(year,logs);
  const elapsed=days.filter(d=>d.date<=cutoff);
  const race=standings(elapsed);
  const peak=[...elapsed].sort(byHours)[0];
  const weekdayHours=Array<number>(7).fill(0);
  for (const day of elapsed) weekdayHours[day.weekday]+=day.hours;
  const moodCounts=(['great','good','meh','grind'] as const).map(mood=>({mood,n:sessions.filter(l=>l.mood===mood).length}));
  const tagged=moodCounts.reduce((n,m)=>n+m.n,0);
  const contexts=sessions.filter(l=>l.context);
  const coOp=contexts.filter(l=>l.context==='co-op'||l.context==='couch-co-op').length;
  const returning=records.filter(r=>r.sessions>=2).length;
  const genres=new Set(entries.map(e=>e.game.genre).filter(Boolean));
  const genreTagged=entries.filter(e=>e.game.genre).length;
  const active=elapsed.filter(d=>d.games.length).length;
  const dna=[
    {name:'Consistency',score:pct(active,elapsed.length),hint:active+' of '+elapsed.length+' days played'},
    {name:'Loyalty',score:pct(returning,entries.length),hint:returning+' of '+entries.length+' games revisited'},
    {name:'Focus',score:pct(data.topGame?.hours||0,data.totalHours),hint:'Playtime in your #1 game'},
    ...(genreTagged?[{name:'Variety',score:pct(genres.size,genreTagged),hint:genres.size+' genres across '+genreTagged+' tagged games'}]:[]),
    ...(contexts.length?[{name:'Co-op',score:pct(coOp,contexts.length),hint:coOp+' of '+contexts.length+' sessions with context'}]:[]),
    ...(tagged?[{name:'Joy',score:pct(moodCounts[0].n,tagged),hint:moodCounts[0].n+' of '+tagged+' moods marked great'}]:[]),
  ];
  const persona = contexts.length>=5 && coOp*2>contexts.length ? 'Party leader' :
    data.topGame && data.topGame.percentage>=50 ? 'One-world wonder' :
    data.longestStreak>=14 ? 'Streak keeper' : genres.size>=5 ? 'World hopper' : 'Free spirit';
  const happiest=records.filter(g=>g.tagged>=5).sort((a,b)=>b.great/b.tagged-a.great/a.tagged)[0];
  const loyal=[...records].sort((a,b)=>b.months-a.months || b.sessions-a.sessions)[0];
  const frequent=[...records].sort((a,b)=>b.sessions-a.sessions)[0];
  const comparison=yearComparison(games,year,today);
  return {days,race,peak,elapsed:elapsed.length,weekdayHours,moodCounts,tagged,coOp,contexts:contexts.length,
    dna,persona,moments,loyal,frequent,happiest,comparison,eras:bestRuns(elapsed),questions:predictions(records,elapsed)};
}

export type FullStats = ReturnType<typeof fullRewind>;
