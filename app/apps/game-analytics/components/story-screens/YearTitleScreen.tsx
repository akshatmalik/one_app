'use client';

import { hoursLabel } from '../../lib/full-rewind';

import { motion } from 'framer-motion';
import type { YearInReviewFullData } from '../../lib/calculations';
import { GameArt, Sparkles } from '../RewindArcade';

interface Props { data: YearInReviewFullData; yearTitle?: string; spending:boolean; onSpending:(value:boolean)=>void; }

export function YearTitleScreen({ data, yearTitle, spending, onSpending }: Props) {
  return <div className="rw-intro">
    <Sparkles/>
    <motion.div initial={{y:25,opacity:0}} animate={{y:0,opacity:1}}>
      <p>{yearTitle || 'Full Rewind · Your year in games'}</p>
      <h1>{data.year}</h1>
    </motion.div>
    <div className="rw-hand">
      {data.gamesPlayed.slice(0,3).map((e,i,all) => {
        const middle = all.length===3 ? [1,0,2][i] : i;
        const {game, hours}=all[middle];
        const tilt = i - (all.length-1)/2;
        return <motion.div key={game.id} initial={{y:90,opacity:0,rotate:0}} animate={{y:20*Math.abs(tilt),opacity:1,rotate:tilt*12}}
          transition={{delay:.15+i*.12,type:'spring',damping:14}} style={{zIndex:3-middle}}>
          <GameArt game={game}/>
          <span className="rw-dim"/>
          <b>#{middle+1}</b><strong>{game.name}</strong><span>{hoursLabel(hours)}</span>
        </motion.div>;
      })}
    </div>
    <motion.p initial={{opacity:0}} animate={{opacity:1}} transition={{delay:.65}}>
      {hoursLabel(data.totalHours)} across {data.uniqueGames} {data.uniqueGames===1?'game':'games'}<br/>
      <span>{data.daysActive} days played · {data.completedGames.length} finished</span>
    </motion.p>
    <label className="fr-toggle" data-share-hide="true">
      <input type="checkbox" checked={spending} onChange={e=>onSpending(e.target.checked)}/> Include spending
    </label>
  </div>;
}
