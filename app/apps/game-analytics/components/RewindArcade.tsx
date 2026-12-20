'use client';

import { hoursLabel, yearCutoff } from '../lib/full-rewind';

import { useState } from 'react';
import { ArrowUpRight, Check, Dices, Flame, Gamepad2, Headphones, Heart, Play, Trophy, X } from 'lucide-react';
import type { YearInReviewFullData } from '../lib/calculations';
import type { Game } from '../lib/types';
import { count } from '../lib/rewind';

type Year = YearInReviewFullData;

// The fallback art is a 4 by 4 sheet of original landscapes. Preserve the
// aspect ratio of each tile even on wide screens and narrow ballot cards.
export function World({ tile }: { tile: number }) {
  return <span className="rw-world" aria-hidden="true"><span style={{
    backgroundPosition: (tile%4)*100/3 + '% ' + Math.floor(tile/4)*100/3 + '%',
  }} /></span>;
}

const scenery: Record<string, number> = {
  'Stardew Valley':2, 'Outer Wilds':5, 'It Takes Two':1, 'Slay the Spire':4,
  Tunic:8, 'Forza Horizon 5':0, 'Dead Cells':3, 'The Witcher 3':15, 'Rocket League':11,
  Subnautica:9, 'No Man’s Sky':5, Spiritfarer:14, Control:12, 'Alan Wake 2':7, Balatro:0,
  Journey:6, 'Sea of Stars':13, 'Portal 2':11, 'Ghost of Yotei':10, 'Silent Hill 2':7,
};
export function GameArt({game}: {game: Game}) {
  const seed = [...game.name].reduce((n,c) => n+c.charCodeAt(0),0);
  return <>
    <World tile={scenery[game.name] ?? seed%16}/>
    {game.thumbnail && <img className="absolute inset-0 h-full w-full object-cover" alt="" src={game.thumbnail}
      onError={e => {e.currentTarget.hidden=true;}} />}
  </>;
}

export function Sparkles({celebrate=false}: {celebrate?: boolean}) {
  return <span className={celebrate ? 'rw-confetti' : 'rw-stars'} aria-hidden="true">
    {Array.from({length:celebrate?54:17},(_,i) => <i key={i} style={{
      left: (i*37%99)+'%', top: celebrate ? '-12px' : (i*43%85)+'%',
      animationDelay: (celebrate ? i%13*.065 : -i*.43)+'s', animationDuration:(1.3+i%6*.27)+'s',
    }}/>)}
  </span>;
}

export function Banner({year, children, night=false}: {year: number; children: React.ReactNode; night?: boolean}) {
  return <section className="rw-banner">
    <Sparkles/>
    <div className="rw-hero-copy">
      <div className="rw-caption">{night ? '★  Main event  ★' : '★  Your year in games  ★'}</div>
      <h1>{night ? 'Awards' : 'Rewind'}<br/><span>{night ? 'Night' : year}</span></h1>
      {children}
    </div>
  </section>;
}

export function Scoreboard({data}: {data: Year}) {
  return <div className="rw-score">
    {[[hoursLabel(data.totalHours),'Playtime'],[data.uniqueGames,'Games'],[data.daysActive,'Days played'],[data.completedGames.length,'Finished']].map(([value,label]) =>
      <div key={label}><strong>{value}</strong>{label}</div>)}
  </div>;
}

function MonthExplorer({data}: {data: Year}) {
  const [key,setKey] = useState(data.peakMonth?.monthKey || data.monthBreakdown[0].monthKey);
  const month = data.monthBreakdown.find(m=>m.monthKey===key)!;
  const cutoff = data.year+'-'+yearCutoff(data.year,new Date());
  const ranked = data.gamesPlayed.map(({game}) => {
    const logs = game.playLogs?.filter(l => l.date.startsWith(key) && l.date.slice(0,10)<=cutoff) || [];
    return {game,hours:logs.reduce((sum,l)=>sum+l.hours,0)};
  }).filter(e=>e.hours>0).sort((a,b)=>b.hours-a.hours);
  return <section className="rw-panel rw-months">
    <div className="rw-heading"><h3>Replay the months</h3><span className="rw-caption">{month.monthLabel} · {+month.hours.toFixed(1)}h</span></div>
    <div className="rw-chart">{data.monthBreakdown.map(m =>
      <button key={m.monthKey} aria-label={m.monthLabel + ' · ' + m.hours.toFixed(1) + ' hours'} aria-pressed={m.monthKey===key} onClick={()=>setKey(m.monthKey)}>
        <i style={{height: Math.max(3,82*m.hours/(data.peakMonth?.hours || 1))}}/>
        <span>{m.monthLabel}</span>
      </button>)}</div>
    <div className="rw-month-focus" aria-live="polite">
      {ranked[0] ? <>
        <div className="rw-square"><GameArt game={ranked[0].game}/></div>
        <div><p className="rw-caption">{month.monthLabel} favorite</p><strong>{ranked[0].game.name}</strong>
          <p>{+ranked[0].hours.toFixed(1)}h · {Math.round(ranked[0].hours/month.hours*100)}% of the month</p></div>
      </> : <p>No sessions logged in {month.monthLabel}.</p>}
    </div>
  </section>;
}

function Trivia({data}: {data: Year}) {
  const [step,setStep] = useState(0);
  const [answers,setAnswers] = useState<string[]>([]);
  const entries = data.gamesPlayed;
  const sessions = [...entries].sort((a,b)=>b.sessions-a.sessions)[0];
  const questions = [
    {text:'Which game got the most hours?', correct:entries.filter(e=>e.hours===data.topGame?.hours).map(e=>e.game.name), fact:data.topGame?.hours.toFixed(1)+' hours'},
    {text:'Which game had the longest single session?', correct:entries.filter(e=>e.game.playLogs?.some(l=>l.date.startsWith(data.year+'-') && l.hours===data.longestSession?.hours)).map(e=>e.game.name), fact:data.longestSession?.hours+' hours in one sitting'},
    {text:'Which game did you start up most often?', correct:entries.filter(e=>e.sessions===sessions.sessions).map(e=>e.game.name),fact:count(sessions.sessions,'session')},
  ];
  const q = questions[step];
  const answer = answers[step];
  const score = answers.filter((a,i)=>questions[i].correct.includes(a)).length;
  const choices = q ? [...new Set([q.correct[0],...entries.map(e=>e.game.name)])].slice(0,3) : [];
  if (q) choices.splice((step+1)%choices.length,0,choices.shift()!);
  if (!data.longestSession || entries.length<2) return null;
  return <section className="rw-panel rw-quiz">
    <div className="rw-heading"><h3><Dices size={20}/> Pop quiz</h3><span className="rw-caption">{q ? 'Round '+(step+1)+'/3' : 'High score'}</span></div>
    {q ? <>
      <p className="font-bold">{q.text}</p>
      {choices.map(name => <button key={name} disabled={!!answer} onClick={()=>setAnswers([...answers,name])}
        className={answer && q.correct.includes(name) ? 'correct' : answer===name ? 'miss' : ''}>
        {name}{answer && (q.correct.includes(name)?<Check size={16}/>:name===answer?<X size={16}/>:null)}</button>)}
      {answer && <div className="rw-heading"><p role="status">{q.correct.includes(answer)?'Nailed it!':'So close!'} {q.fact}.</p>
        <button className="rw-chip" onClick={()=>setStep(step+1)}>{step===2?'Score':'Next'} →</button></div>}
    </> : <div className="text-center"><strong className="rw-title">{score}/3</strong>
      <p className="my-4">{score===3?'Perfect run! You know your save file.':'Your stats had a few surprises.'}</p>
      <button className="rw-btn" onClick={()=>{setStep(0);setAnswers([]);}}>Retry</button></div>}
  </section>;
}

export function ArcadeHome({data, tagged, awarded, total, champion, go, play}: {
  data: Year; tagged:number; awarded:number; total:number; champion?:string;
  go:(screen:'memories'|'awards'|'wrapped')=>void; play?:()=>void;
}) {
  const entries=data.gamesPlayed;
  const routes = [
    {id:'memories',name:'Tag memories',text:tagged+' / '+entries.length+' tagged',tile:10,icon:Heart},
    {id:'awards',name:'Awards Night',text:champion || awarded+' / '+total+' trophies',tile:4,icon:Trophy},
    {id:'wrapped',name:'Create Wrapped',text:'Make your story cards',tile:5,icon:Gamepad2},
  ] as const;
  return <>
    <Banner year={data.year}>
      <button className="rw-btn" onClick={play ?? (()=>go('awards'))}><Play fill="currentColor" size={15}/>{play?'Play my recap':'Awards Night'}</button>
    </Banner>
    <Scoreboard data={data}/>
    <div className="rw-lanes">
      {routes.map(r => <button key={r.id} onClick={()=>go(r.id)}>
        <World tile={r.tile}/><span className="rw-dim"/>
        <span className="rw-heading"><r.icon size={22}/><ArrowUpRight size={18}/></span>
        <strong>{r.name}</strong><span>{r.text}</span>
      </button>)}
    </div>
    <div className="rw-dashboard"><MonthExplorer data={data}/><Trivia data={data}/></div>
    <section className="rw-panel">
      <div className="rw-heading"><h3><Flame size={21}/> Most played</h3><span className="rw-caption"><Headphones size={14}/> {count(data.totalSessions,'session')}</span></div>
      <div className="rw-top">
        {entries.slice(0,5).map(({game,hours},i)=><div key={game.id}>
          <div className="rw-square"><GameArt game={game}/><b>#{i+1}</b></div>
          <strong>{game.name}</strong><p>{+hours.toFixed(1)}h</p>
        </div>)}
      </div>
    </section>
  </>;
}
