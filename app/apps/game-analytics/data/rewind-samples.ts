import type { Game, PlayLog, SessionVibe } from '../lib/types';

// Runs are [month, first day, sessions, days between sessions]. All dates
// are local calendar dates. Hours come only from logs, never a second baseline.
type Run = [number, number, number, number];
type Season = [string, string, number, number, SessionVibe, Run[], string, string];

const seasons: Season[] = [
  ['Stardew Valley', 'Simulation', 15, 9, 'wind-down', Array.from({length:12}, (_,i) => [i+1,1,4,7]), 'The first parsnip harvest paid for a new backpack.', 'Finally put the last bundle in the community center.'],
  ['Outer Wilds', 'Adventure', 20, 10, 'exploration', [[1,4,8,3]], 'Flew straight into the sun. Good start.', 'I stayed for the entire credits in silence.'],
  ['It Takes Two', 'Platformer', 18, 9, 'social', [[2,3,7,4]], 'Lost all sense of teamwork to a minigame.', 'Finished together on the couch. We both want a rematch.'],
  ['Slay the Spire', 'Strategy', 9, 9, 'competitive', [[2,8,8,2],[3,2,9,3],[11,9,8,2]], 'Thought I understood the deck until the first boss.', 'Back after eight months. One HP and a win!'],
  ['Tunic', 'Adventure', 21, 9, 'exploration', [[3,4,10,2]], 'Started sketching routes on paper.', 'The answer was in the manual all along.'],
  ['Forza Horizon 5', 'Racing', 32, 8, 'competitive', [[4,2,11,2],[7,1,7,4]], 'My first clean lap.', 'Won by a fraction of a second in the rain.'],
  ['Dead Cells', 'Roguelike', 7, 8, 'achievement-hunting', [[4,12,6,3],[5,3,10,2]], 'The first boss made a very convincing argument for a shield.', 'First clear with a ridiculous ice build.'],
  ['The Witcher 3', 'RPG', 12, 10, 'story', [[5,5,12,2],[6,1,14,2],[7,2,14,1],[8,4,7,3]], 'Took a contract and got distracted by a card game.', 'One last ride through the vineyard at sunset.'],
  ['Rocket League', 'Sports', 0, 8, 'competitive', [[6,5,6,4],[7,3,10,2],[8,1,6,4],[12,1,5,4]], 'My first aerial was an own goal.', 'Overtime winner with the whole squad watching.'],
  ['Subnautica', 'Survival', 16, 9, 'exploration', [[7,5,12,2],[8,2,10,2]], 'Built a tiny base on the reef.', 'Turned off the engine to listen to the deep. Terrible idea.'],
  ['No Man’s Sky', 'Exploration', 25, 6, 'exploration', [[8,7,5,4]], 'Named a planet after my dog.', 'Beautiful views. The crafting lost me.'],
  ['Spiritfarer', 'Adventure', 10, 10, 'story', [[9,1,12,2]], 'Met my first passenger.', 'Had to put down the controller for that last goodbye.'],
  ['Control', 'Action', 8, 9, 'story', [[9,16,5,3],[10,2,6,3]], 'Every office door made me nervous.', 'The maze sequence deserved an encore.'],
  ['Alan Wake 2', 'Horror', 29, 9, 'story', [[10,10,11,2]], 'Dimmed every light in the room.', 'That musical number! I replayed it immediately.'],
  ['Balatro', 'Strategy', 14, 10, 'wind-down', [[11,1,17,1],[12,1,8,2]], 'A quick hand before bed.', 'Broke a million chips with a deck I almost abandoned.'],
  ['Journey', 'Adventure', 6, 9, 'social', [[11,28,1,1]], 'A stranger walked with me the entire way.', 'A stranger walked with me the entire way.'],
  ['Sea of Stars', 'RPG', 19, 8, 'story', [[12,1,10,2]], 'The campfire music got me.', 'Beat the final boss just before dinner.'],
  ['Portal 2', 'Puzzle', 3, 10, 'social', [[12,5,6,3]], 'My co-op partner dropped me into the abyss.', 'We finally solved it without looking anything up.'],
];

// A new set of purchases gives the second year its own genres and highlights.
const newcomers: Record<number,Season> = {
  2: ['Overcooked! 2','Party',12,8,'social',[[1,9,7,3],[2,3,5,5]],'The entire kitchen caught fire.','Three stars and still friends.'],
  4: ['Animal Well','Puzzle',15,10,'exploration',[[3,3,9,3]],'Dropped a firecracker into a well.','A whole world hiding behind the credits.'],
  5: ['Hi-Fi Rush','Rhythm',22,9,'achievement-hunting',[[4,1,12,2]],'Already tapping my foot.','Finally landed that combo on the beat.'],
  9: ['Dredge','Adventure',18,9,'exploration',[[7,1,6,4],[8,5,7,3]],'Got stuck out at sea after sunset.','That last catch had too many eyes.'],
  10: ['The Callisto Protocol','Horror',17,5,'story',[[8,2,4,2]],'Loved the lighting in the first corridor.','The dodge timing wore me down.'],
  13: ['Inscryption','Strategy',11,10,'story',[[10,1,16,1]],'A card just spoke to me.','I need to tell someone about that twist.'],
  16: ['Gris','Platformer',8,9,'wind-down',[[12,1,4,2]],'Waited to see the first splash of color.','A beautiful last evening with headphones on.'],
};

const pad = (n: number) => String(n).padStart(2,'0');

export function rewindSamples(today = new Date()): Game[] {
  const now = today.getFullYear();
  const cutoff = [now,pad(today.getMonth()+1),pad(today.getDate())].join('-');
  const games: Game[] = [];
  const schedule = [...seasons, ...Object.values(newcomers)];
  schedule.forEach(([name, genre, price, rating, vibe, runs, opening, ending], i) => {
    const id = 'rewind-' + i;
    const playLogs: PlayLog[] = [];
    const debut = i >= seasons.length;
    const year = debut || (!newcomers[i] && i%2) ? now : now-1;
    // Alternate completion years and replays, with a different pace each year.
    for (const y of [now-1,now]) {
      if (debut ? y < now : newcomers[i] && y === now) continue;
      const run: PlayLog[] = [];
      for (const [month, start, length, interval] of runs) {
        for (let n=0; n<length; n++) {
          const date = [y,pad(month),pad(start+n*interval)].join('-');
          if (length > 4 && n % 4 === 2 && y !== year) continue;
          const hours = i === 7 && month === 7 && n === 5 ? 8.5 :
            (i === 0 || i === 8 || i === 14 ? 0.5 : 1.25) + ((i*7+n*3+month+y)%8)*0.25;
          run.push({ id: id+'-'+date, date, hours, vibe,
            context: vibe === 'social' ? 'couch-co-op' : i === 8 ? 'online' : 'solo',
            mood: n%5 === 3 ? 'grind' : rating < 7 ? 'meh' : n%3 === 0 ? 'great' : 'good' });
        }
      }
      run[0].notes = y === now && !debut ? 'Back for another run. ' + opening : opening;
      run[run.length-1].notes = ending;
      playLogs.push(...run.filter(l => l.date <= cutoff));
    }
    if (!playLogs.length) return;
    const startDate = playLogs[0].date;
    const finished = runs[runs.length-1];
    const end = [year,pad(finished[0]),pad(finished[1]+(finished[2]-1)*finished[3])].join('-');
    const ongoing = i === 0 || i === 8 || i === 14 || end > cutoff;
    const status = ongoing ? 'In Progress' : rating < 7 ? 'Abandoned' : 'Completed';
    games.push({
      id, name, userId:'sample', createdAt:startDate, updatedAt:cutoff,
      hours:0, rating, genre, price, platform:'PC', purchaseSource:'Steam', acquiredFree:price===0,
      status, playLogs, startDate, datePurchased: startDate,
      ...(!ongoing && { endDate:end, review:ending }),
    });
  });
  for (const y of [now-1,now]) {
    games.push({ id:'shelf-'+y, name:y===now?'Satisfactory':'Frostpunk', price:28, genre:'Strategy',
      rating:0, hours:0, status:'Not Started', userId:'sample', createdAt:cutoff, updatedAt:cutoff, datePurchased:y+'-01-01' });
    for (const [q, i] of (y === now ? [3,7,11,14] : [1,6,11,14]).entries()) {
      const date = y + '-' + pad(3*(q+1)) + '-28';
      if (date > cutoff) continue;
      const periodKey = y+'-Q'+(q+1);
      (games[i].awards ??= []).push({ id:'demo-'+periodKey, category:'game_of_quarter', categoryLabel:'Game of the Quarter',
        categoryIcon:'🥇', periodType:'quarter', periodLabel:'Q'+(q+1)+' '+y, periodKey, awardedAt:date+'T12:00:00Z' });
    }
  }
  return games;
}

// Only used as a comparison year inside the isolated demo.
export function comparisonSamples(year:number):Game[] {
  return ['Hades','Hollow Knight','Celeste','Ori','Firewatch','Disco Elysium',
    'Titanfall 2','Bastion','Superhot','Transistor','Inside','Fez'].map((name,i)=>{
    const id='previous-'+i;
    const start=year+'-'+pad(i+1)+'-';
    const playLogs=Array.from({length:10+i%5},(_,n)=>({
      id:id+'-'+n,date:start+pad(2*n+1),hours:1+((i+n)%6)/2,
    }));
    return {id,name,playLogs,hours:0,price:10+i,rating:8,userId:'sample',startDate:start+'01',
      createdAt:start+'01',datePurchased:start+'01',updatedAt:start+'28',
      status:i%3?'Completed':'In Progress',...(i%3 && {endDate:start+'28'})};
  });
}
