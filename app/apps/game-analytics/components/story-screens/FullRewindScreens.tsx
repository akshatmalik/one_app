'use client';

import { useState, useEffect, type ReactNode } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Lock, Pause, Play, RotateCcw } from 'lucide-react';
import { GameArt, Sparkles } from '../RewindArcade';
import type { Game } from '../../lib/types';
import type { YearInReviewFullData as Year } from '../../lib/calculations';
import { hoursLabel, shortDate, type FullStats } from '../../lib/full-rewind';

type Props = { stats: FullStats };
const colors = ['#ffdb75', '#6ff4dd', '#ff89c6', '#a693ff', '#77baff'];
const week = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];

function Scene({label, title, children}: {label:string; title:string; children:ReactNode}) {
  return <section className="fr-scene">
    <p className="fr-label">{label}</p>
    <h2>{title}</h2>
    {children}
  </section>;
}

function Entry({game, subtitle, value}: {game:Game; subtitle:string; value:string}) {
  return <div className="fr-entry">
    <div className="rw-square"><GameArt game={game}/></div>
    <div><small>{subtitle}</small><strong>{game.name}</strong></div>
    <b>{value}</b>
  </div>;
}

export function LeaderboardRace({stats}:Props) {
  const reduced = useReducedMotion();
  const {race} = stats;
  const last = race.length-1;
  const first = Math.max(0,race.findIndex(f=>f.ranks.length));
  const [index,setIndex] = useState(reduced ? last : first);
  const [running,setRunning] = useState(!reduced);
  const [speed,setSpeed] = useState(1);
  const done = index===last;
  useEffect(()=>{
    if (!running || done) return;
    const timer = window.setInterval(()=>setIndex(i=>Math.min(i+1,last)), 15000/Math.max(1,last-first)/speed);
    return ()=>window.clearInterval(timer);
  },[running,done,last,first,speed]);
  const frame = race[index];
  return <Scene label="Live standings · Cumulative hours" title="Race to #1">
    <div className="fr-row"><b>{shortDate(frame.date)}</b><span>{frame.leadChanges} lead changes</span></div>
    <div className="fr-race">
      {frame.ranks.map(({game,hours},i)=><motion.div key={game.id} className="fr-runner"
        initial={false} animate={{y:i*63}} transition={{duration:reduced?0:.25}}>
        <b style={{color:colors[i]}}>{i+1}</b>
        <div className="rw-square"><GameArt game={game}/></div>
        <div className="flex-1 min-w-0">
          <div className="fr-row"><strong className="truncate">{game.name}</strong><span>{hoursLabel(hours)}</span></div>
          <div className="fr-track"><i style={{background:colors[i],width:100*hours/(frame.ranks[0].hours||1)+'%'}}/></div>
        </div>
      </motion.div>)}
    </div>
    <div data-share-hide="true" className="fr-row">
      <button className="fr-btn" aria-label={done?'Replay race':running?'Pause race':'Run race'}
        onClick={()=>{if(done) setIndex(first); setRunning(done || !running);}}>
        {done?<RotateCcw size={17}/>:running?<Pause size={17}/>:<Play size={17}/>}
      </button>
      <input type="range" className="grow min-w-0" aria-label="Race date" aria-valuetext={shortDate(frame.date)}
        min={first} max={last} value={index} onPointerDownCapture={e=>e.stopPropagation()}
        onChange={e=>{setRunning(false);setIndex(+e.target.value);}}/>
      <button className="fr-btn" onClick={()=>setSpeed(speed===1?2:1)}>{speed}×</button>
    </div>
  </Scene>;
}

export function PlayCalendar({stats}:Props) {
  const {days,peak,elapsed}=stats;
  const [selected,setSelected]=useState(days.indexOf(peak));
  const day=days[selected];
  const [month,setMonth]=useState<number|null>(null);
  const shades=['#312d50','#374782','#387ead','#48c2b3','#86ffcf','#ffe68b'];
  return <Scene label={days.length+' days · Select a month to zoom'} title="Your play map">
    <div className="fr-map">
      {Array.from({length:12},(_,i)=>{
        const prefix=String(i+1).padStart(2,'0');
        const start=days.findIndex(d=>d.date.slice(5,7)===prefix);
        const name=shortDate(days[start].date).split(' ')[0];
        return <button key={i} aria-label={'Zoom '+name} disabled={start>=elapsed} aria-pressed={i===month}
          onClick={()=>{setMonth(i===month?null:i); if(day.date.slice(5,7)!==prefix) setSelected(start);}}>
          <strong>{name}</strong>
          {days.slice(start,start+31).map((d,j)=>d.date.slice(5,7)===prefix &&
            <i key={d.date} className={selected===start+j?'fr-lit':''} style={{backgroundColor:start+j>=elapsed?'transparent':
              shades[d.hours===0?0:Math.ceil(5*d.hours/(peak.hours||1))]}}/>)}
        </button>;
      })}
    </div>
    <div className="fr-scale">Rest {shades.map(s=><i key={s} style={{background:s}}/>)} {hoursLabel(peak.hours)}</div>
    {month!==null && <div className="fr-zoom" data-share-hide="true">
      {days.map((d,i)=>+d.date.slice(5,7)===month+1 && <button key={i} disabled={i>=elapsed}
        aria-label={shortDate(d.date)} aria-pressed={i===selected} className={d.hours?'active':''}
        onClick={()=>setSelected(i)}>{+d.date.slice(8)}</button>)}
    </div>}
    <div className="fr-box">
      <div className="fr-row"><strong>{week[day.weekday]}, {shortDate(day.date)}</strong><b>{hoursLabel(day.hours)}</b></div>
      <p>{day.games.map(e=>e.game.name).join(' · ') || 'Rest day'}</p>
      <input type="range" aria-label="Explore day" aria-valuetext={shortDate(day.date)} min={0} max={elapsed-1} value={selected}
        onPointerDownCapture={e=>e.stopPropagation()} onChange={e=>{setSelected(+e.target.value);setMonth(null);}} data-share-hide="true"/>
    </div>
  </Scene>;
}

export function Marathon({stats,data}:Props & {data:Year}) {
  const {peak}=stats;
  const longest=data.longestSession;
  return <Scene label="Most hours in a day" title={week[peak.weekday]+', '+shortDate(peak.date)}>
    <div className="fr-big">{hoursLabel(peak.hours)}</div>
    {peak.games.map(({game,hours})=><Entry key={game.id} game={game} subtitle="In the rotation" value={hoursLabel(hours)}/>)}
    {longest && <div className="fr-box"><small>Longest single session of the year</small>
      <strong>{longest.gameName} · {hoursLabel(longest.hours)} · {shortDate(longest.date.slice(0,10))}</strong></div>}
  </Scene>;
}

export function Eras({stats}:Props) {
  return <Scene label="Seven days · One obsession" title="Your gaming eras">
    {stats.eras.map(({game,hours,from,to,share},i)=>
      <motion.div className="fr-era" key={game.id} initial={{opacity:0,y:15}} animate={{opacity:1,y:0}} transition={{delay:.15*i}}>
        <GameArt game={game}/>
        <div><small>{shortDate(from)} – {shortDate(to)}</small><strong>{game.name}</strong>
          <b style={{color:colors[i]}}>{hoursLabel(hours)} · {share}% of your week’s playtime</b>
        </div>
      </motion.div>)}
    <p>You played each game on at least two days and gave it half or more of that week’s hours.</p>
  </Scene>;
}

export function Rhythm({stats}:Props) {
  const {weekdayHours,tagged,moodCounts,contexts,coOp}=stats;
  const max=Math.max(...weekdayHours);
  const favorite=week[weekdayHours.indexOf(max)];
  return <Scene label="Your weekly rhythm" title={favorite+' mode'}>
    <p>{hoursLabel(max)} on {favorite}s, your most played day.</p>
    <div className="fr-week">{weekdayHours.map((h,i)=><div key={i}>
      <span>{+h.toFixed(1)}</span>
      <motion.i initial={{height:1}} animate={{height:135*h/(max||1)+2}}
        style={{background:h===max?colors[0]:colors[3]}} transition={{delay:.06*i}}/>
      <strong>{week[i].slice(0,3)}</strong>
    </div>)}</div>
    {tagged>0 && <div className="fr-box">
      <strong>How {tagged} sessions felt</strong>
      <div className="fr-moods">{moodCounts.map(({mood,n},i)=><i key={mood} style={{width:100*n/tagged+'%',background:colors[i]}}/>)}</div>
      <div className="fr-row flex-wrap">{moodCounts.map(({mood,n},i)=><b key={mood} style={{color:colors[i]}}>{n} {mood}</b>)}</div>
    </div>}
    {contexts>0 && <p>{coOp} co-op sessions out of {contexts} with a play context.</p>}
  </Scene>;
}

export function Flashbacks({stats}:Props) {
  const [i,setIndex]=useState(0);
  const [revealed,setRevealed]=useState(false);
  const {game,text,date}=stats.moments[i];
  return <div className="w-full max-w-md" data-share-hide="true">
    <Scene label={'Private · '+(i+1)+' / '+stats.moments.length} title="Remember this?">
      <div className="fr-note" key={i}>
        <small>{date?shortDate(date):'Your Rewind note'}</small>
        {revealed ? <><blockquote>“{text}”</blockquote>
          <div className="rw-square mx-auto"><GameArt game={game}/></div>
          <strong>{game.name}</strong></> :
          <button className="fr-btn" onClick={()=>setRevealed(true)}><Lock size={15}/> Reveal my note</button>}
      </div>
      <p>Private notes stay out of shared images.</p>
      {stats.moments.length>1 && <button className="fr-btn" onClick={()=>{setIndex((i+1)%stats.moments.length);setRevealed(false);}}>Next memory →</button>}
    </Scene>
  </div>;
}

export function Quiz({stats,onNext}:Props & {onNext:()=>void}) {
  const {questions}=stats;
  const [step,setStep]=useState(0);
  const [answers,setAnswers]=useState<string[]>([]);
  const question=questions[step];
  const answer=answers[step];
  const last=step===questions.length-1;
  const score=answers.filter((a,i)=>a===questions[i].correct).length;
  return <Scene label={'Pop quiz · '+(step+1)+' / '+questions.length} title="Know your year?">
    <div className="fr-box">
      <h3>{question.prompt}</h3>
      {question.options.map((name,i)=><button key={name} className="fr-choice" disabled={!!answer}
        data-result={answer?(name===question.correct?'yes':name===answer?'no':''):''}
        onClick={()=>setAnswers([...answers,name])}><b>{String.fromCharCode(65+i)}</b>{name}
        {answer && name===question.correct?' ✓':''}</button>)}
      <div aria-live="polite">{answer && <>
        <strong>{answer===question.correct?'Nailed it!':'It was '+question.correct+'.'} {last && 'Score '+score+' / '+questions.length}</strong>
        <p>{question.detail}</p>
      </>}</div>
    </div>
    <button className="fr-btn" data-share-hide="true" onClick={answer && !last?()=>setStep(step+1):onNext}>
      {answer?last?'Continue →':'Next question →':'Skip quiz →'}
    </button>
  </Scene>;
}

export function GamingDNA({stats}:Props) {
  return <Scene label="Your gaming DNA" title={stats.persona}>
    <div className="fr-box fr-dna">
      {stats.dna.map(({name,score,hint},i)=><div key={name}>
        <div className="fr-row"><strong>{name}</strong><b>{score}%</b></div>
        <div className="fr-track"><motion.i initial={{width:0}} animate={{width:score+'%'}}
          transition={{duration:.65,delay:.08*i}} style={{background:colors[i%colors.length]}}/></div>
        <small>{hint}</small>
      </div>)}
    </div>
  </Scene>;
}

export function Versus({stats,year,spending}:Props & {year:number;spending:boolean}) {
  const {previous,current,through}=stats.comparison;
  const rows: [keyof typeof current,string][]=[
    ['hours','Hours'],['sessions','Sessions'],['days','Active days'],['played','Games'],['finished','Finished'],
  ];
  if (spending) rows.push(['spent','Spent ($)']);
  return <Scene label={through?'Both years through '+through:'Full calendar years'} title="You vs. last year">
    <div className="fr-box fr-versus">
      <div className="fr-row"><b>{year-1}</b><strong>VS</strong><b>{year}</b></div>
      {rows.map(([key,label])=>{
        const a=previous[key], b=current[key];
        const diff=+(b-a).toFixed(2);
        return <div key={key}>
          <div className="fr-row"><strong>{+a.toFixed(2)}</strong>
            <span>{label} {diff>0?'+':''}{diff || '· tied'}</span><strong>{+b.toFixed(2)}</strong></div>
          <div className="fr-track"><i style={{width:100*a/(a+b||1)+'%',background:colors[2]}}/>
            <i style={{width:100*b/(a+b||1)+'%',background:colors[1]}}/></div>
        </div>;
      })}
    </div>
  </Scene>;
}

export function AlternateAwards({stats,data,champion,prediction,spending}:Props & {
  data:Year; champion?:Game; prediction?:Game; spending:boolean;
}) {
  const {frequent,loyal,happiest}=stats;
  return <Scene label="Alternate universe awards" title="If the stats voted">
    {data.topGame && <Entry game={data.topGame.game} subtitle="Most hours" value={hoursLabel(data.topGame.hours)}/>}
    <Entry game={frequent.game} subtitle="Most sessions" value={frequent.sessions+' plays'}/>
    <Entry game={loyal.game} subtitle="Most months played" value={loyal.months+' mo'}/>
    {happiest && happiest.great>0 && <Entry game={happiest.game} subtitle="Most “great” by % · 5+ moods"
      value={happiest.great+'/'+happiest.tagged}/>}
    {spending && data.bestValueGame && <Entry game={data.bestValueGame.game} subtitle="Best value this year"
      value={'$'+data.bestValueGame.costPerHour.toFixed(2)+'/h'}/>}
    {prediction && <Entry game={prediction} subtitle="Ceremony prediction" value="GOTY"/>}
    {champion?<Entry game={champion} subtitle="Your decision" value="★ GOTY"/>:
      <p>Which one would you crown? You get the final vote on Awards Night.</p>}
  </Scene>;
}

export function Finale({data,closing,onCapsule,yearTitle}:{
  data:Year;closing?:string;onCapsule?:()=>void;yearTitle?:string;
}) {
  return <Scene label={yearTitle || data.year+' · Full Rewind'} title="That’s your year">
    <Sparkles celebrate/>
    <div className="fr-finale">
      {data.gamesPlayed.slice(0,3).map(({game})=><div key={game.id} className="rw-square"><GameArt game={game}/></div>)}
    </div>
    <div className="fr-big">{hoursLabel(data.totalHours)}</div>
    <strong>{data.uniqueGames} games · {data.daysActive} days · {data.completedGames.length} finished</strong>
    <p>{closing || 'What would you tell your future self about this year?'}</p>
    {onCapsule && <button data-share-hide="true" className="fr-btn" onClick={onCapsule}>Time capsule →</button>}
  </Scene>;
}
