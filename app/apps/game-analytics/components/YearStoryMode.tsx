'use client';

import { useContext, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, ChevronLeft, ChevronRight, Play, Pause, ChevronDown, Lock } from 'lucide-react';
import { World, GameArt, Sparkles } from './RewindArcade';
import { categories } from '../lib/rewind';
import { ShareButton } from './ShareButton';
import { Game } from '../lib/types';
import { YearInReviewFullData } from '../lib/calculations';
import { generateYearBlurbs, YearAIBlurbType, AIBlurbResult } from '../lib/ai-game-service';
import { useAwards, awardYearKey } from '../hooks/useAwards';
import { AwardsSummaryCard, AwardPickInfo } from './story-screens/AwardsSummaryCard';
import { AwardsHub } from './AwardsHub';
import { GameWithMetrics } from '../hooks/useAnalytics';

import { YearTitleScreen } from './story-screens/YearTitleScreen';
import { YearInNumbersScreen } from './story-screens/YearInNumbersScreen';
import { YearChaptersScreen } from './story-screens/YearChaptersScreen';
import { YearGameOfYearScreen } from './story-screens/YearGameOfYearScreen';
import { YearTop10Screen } from './story-screens/YearTop10Screen';
import { YearGenreScreen } from './story-screens/YearGenreScreen';
import { YearBestMonthScreen } from './story-screens/YearBestMonthScreen';
import { YearCompletionWallScreen } from './story-screens/YearCompletionWallScreen';
import { YearMoneyScreen } from './story-screens/YearMoneyScreen';
import { YearPlotTwistsScreen } from './story-screens/YearPlotTwistsScreen';

import { YearAIBlurbScreen } from './story-screens/YearAIBlurbScreen';
import { RewindContext } from './GameRewind';
import type { Draft } from '../lib/rewind';
import { fullRewind } from '../lib/full-rewind';
import {
  LeaderboardRace, PlayCalendar, Marathon, Eras, Rhythm, Flashbacks,
  Quiz, GamingDNA, Versus, AlternateAwards, Finale,
} from './story-screens/FullRewindScreens';
import './full-rewind.css';
import { useStorySwipe } from '../hooks/useStorySwipe';

interface YearStoryModeProps {
  data: YearInReviewFullData;
  allGames: Game[];
  onClose: () => void;
  onAwards?: () => void;
  yearTitle?: string;
  draft?: Draft;
  chapterTitles?: Record<string, string>;
  updateGame?: (id: string, updates: Partial<Game>) => Promise<Game>;
}

export function YearStoryMode({ data, allGames, onClose, onAwards, yearTitle, chapterTitles, updateGame, draft }: YearStoryModeProps) {
  const stats = useMemo(()=>fullRewind(data,allGames,draft?.memories),[data,allGames,draft?.memories]);
  const capsule = useContext(RewindContext)?.capsule;
  const [showCapsule,setShowCapsule] = useState(false);
  const [spending,setSpending] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [currentScreen, setCurrentScreen] = useState(0);
  const screenCaptureRef = useRef<HTMLDivElement>(null);
  const [direction, setDirection] = useState(0);
  const [aiBlurbs, setAiBlurbs] = useState<Partial<Record<YearAIBlurbType, AIBlurbResult>>>({});
  const [isLoadingAI, setIsLoadingAI] = useState(true);
  const [showAwardsHub, setShowAwardsHub] = useState(false);

  const currentScreenRef = useRef(0);
  const totalScreensRef = useRef(0);
  useEffect(() => { currentScreenRef.current = currentScreen; }, [currentScreen]);

  const goToNext = useCallback(() => {
    if (currentScreenRef.current < totalScreensRef.current - 1) {
      setDirection(1); setCurrentScreen(currentScreenRef.current + 1);
    }
  }, []);

  const goToPrevious = useCallback(() => {
    if (currentScreenRef.current > 0) {
      setDirection(-1); setCurrentScreen(currentScreenRef.current - 1);
    }
  }, []);

  // Award summary
  const yearDate = new Date(data.year, 0, 1);
  const yearAwardKey = useMemo(() => awardYearKey(yearDate), [data.year]);
  const { getPicksForPeriod } = useAwards(allGames, updateGame || (async (id: string) => allGames.find(g => g.id === id) as Game));
  const yearPicks = useMemo(() => getPicksForPeriod('year', yearAwardKey), [getPicksForPeriod, yearAwardKey]);

  const awardPickInfos: AwardPickInfo[] = useMemo(() => {
    return categories(data).map(cat => {
      const pickedGameId = yearPicks[cat.id];
      const pickedGame = pickedGameId ? allGames.find(g => g.id === pickedGameId) : undefined;
      return { categoryId: cat.id, categoryLabel: pickedGame?.awards?.find(a => a.periodKey === yearAwardKey && a.category === cat.id)?.categoryLabel || cat.label, categoryIcon: cat.icon, gameId: pickedGame?.id, gameName: pickedGame?.name, gameThumbnail: pickedGame?.thumbnail };
    });
  }, [yearPicks, allGames, data, yearAwardKey]);

  // Load AI
  useEffect(() => {
    if (!data.hasData) { setIsLoadingAI(false); return; }
    const load = async () => {
      try {
        setIsLoadingAI(true);
        const blurbs = await generateYearBlurbs(data.year, data.topGame?.game.name || null, data.totalHours, data.topGenre, data.completedGames.length, data.daysActive, data.longestStreak);
        setAiBlurbs(blurbs);
      } catch { /* silent */ }
      finally { setIsLoadingAI(false); }
    };
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const champion = allGames.find(g => g.id === yearPicks.game_of_year);
  const predicted = allGames.find(g=>g.id===draft?.ballots.game_of_year?.prediction.id);
  const twists = spending ? data.plotTwists : data.plotTwists.filter(t=>
    !['spending_spike','price_leap','free_spree'].includes(t.type));
  const screens = [
    <YearTitleScreen key="Full Rewind" data={data} yearTitle={yearTitle} spending={spending} onSpending={setSpending}/>,
    <YearInNumbersScreen key="By the numbers" data={data}/>,
    <YearChaptersScreen key="Chapters" data={data} chapterTitles={chapterTitles} opening={aiBlurbs['year-opening']?.text}/>,
    data.uniqueGames>1 && <LeaderboardRace key="Race to #1" stats={stats}/>,
    data.topGame && <YearGameOfYearScreen key="Most played" data={data} showSpending={spending}/>,
    data.top10Games.length>=3 && <YearTop10Screen key="Leaderboard" data={data}/>,
    stats.questions.length>0 && <Quiz key="Pop quiz" stats={stats} onNext={goToNext}/>,
    data.hasData && <PlayCalendar key="Play map" stats={stats}/>,
    data.hasData && <Marathon key="Biggest day" stats={stats} data={data}/>,
    data.peakMonth && <YearBestMonthScreen key="Peak month" data={data}/>,
    stats.eras.length>0 && <Eras key="Gaming eras" stats={stats}/>,
    data.hasData && <Rhythm key="Weekly rhythm" stats={stats}/>,
    data.genreBreakdown.length>0 && <YearGenreScreen key="Genres" data={data}/>,
    stats.moments.length>0 && <Flashbacks key="Private memories" stats={stats}/>,
    <YearCompletionWallScreen key="Completions" data={data}/>,
    stats.comparison.previous.sessions>0 && <Versus key="You vs. last year" stats={stats} year={data.year} spending={spending}/>,
    spending && <YearMoneyScreen key="Spending" data={data}/>,
    twists.length>0 && <YearPlotTwistsScreen key="Plot twists" data={{...data,plotTwists:twists}}/>,
    data.hasData && <GamingDNA key="Gaming DNA" stats={stats}/>,
    data.hasData && <YearAIBlurbScreen key="Hot take" blurb={aiBlurbs['year-hot-take']?.text || null}
      type="year-hot-take" isLoading={isLoadingAI} year={data.year}/>,
    data.gamesPlayed.length>0 && <AwardsSummaryCard key="Awards Night" periodType="year" periodLabel={data.year+' Awards'}
      picks={awardPickInfos} totalCategories={awardPickInfos.length}
      onOpenAwardsHub={onAwards ?? (() => setShowAwardsHub(true))}/>,
    champion && <div key="Game of the Year" className="rw-winner relative max-w-md w-full text-center">
      <Sparkles celebrate/>
      <p className="rw-caption">★　Game of the Year　★</p>
      <div className="rw-square mx-auto my-6" style={{width:'55%'}}><GameArt game={champion}/></div>
      <h2 className="rw-title">{champion.name}</h2>
    </div>,
    data.uniqueGames>1 && <AlternateAwards key="Alternate awards" stats={stats} data={data}
      champion={champion} prediction={predicted} spending={spending}/>,
    <Finale key="Finale" data={data} yearTitle={yearTitle} closing={aiBlurbs['year-closing']?.text}
      onCapsule={capsule ? ()=>setShowCapsule(true) : undefined}/>,
  ].filter((screen):screen is React.ReactElement=>!!screen);
  const active = screens[currentScreen]?.key;
  const jump = (i:number) => {
    setDirection(i>currentScreen?1:-1);
    setCurrentScreen(i);
  };

  totalScreensRef.current = screens.length;
  const totalScreens = screens.length;
  useEffect(() => {
    if (!playing || showAwardsHub || showCapsule) return;
    if (currentScreen >= totalScreens - 1) { setPlaying(false); return; }
    const timer = window.setTimeout(goToNext, active==="Race to #1" ? 18000 : 13000);
    return () => window.clearTimeout(timer);
  }, [playing,currentScreen,totalScreens,showAwardsHub,showCapsule,active,goToNext]);

  useEffect(() => {
    const handleKeyPress = (e: KeyboardEvent) => {
      if (showCapsule && e.key==='Escape') { setShowCapsule(false); return; }
      if (showAwardsHub || showCapsule || e.target instanceof HTMLSelectElement || e.target instanceof HTMLInputElement || (e.key === ' ' && e.target instanceof HTMLButtonElement)) return;
      if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); goToNext(); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); goToPrevious(); }
      else if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyPress);
    return () => window.removeEventListener('keydown', handleKeyPress);
  }, [goToNext, goToPrevious, onClose, showAwardsHub, showCapsule]);

  // Lock body scroll while modal is open
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = previous; };
  }, []);

  // Swipe navigation (mobile) — swipe left/right to move between screens
  const { dragProps, guardClick } = useStorySwipe(goToNext, goToPrevious);

  const handleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if ((e.target as Element).closest('button,label,input,select')) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (e.clientX - rect.left < rect.width * 0.3) goToPrevious(); else goToNext();
  };

  const variants = {
    enter: (d: number) => ({ x: d > 0 ? '100%' : '-100%', opacity: 0 }),
    center: { x: 0, opacity: 1 },
    exit: (d: number) => ({ x: d > 0 ? '-100%' : '100%', opacity: 0 }),
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.15 }}
      className="rw-story fixed inset-0 z-[60] bg-[#050508] overflow-hidden"
    >
      <div className="rw-story-controls">
        {active==='Private memories' ? <Lock size={20} aria-label="Private"/> : <ShareButton targetRef={screenCaptureRef} filename={`year-recap-${data.year}-${currentScreen + 1}`} variant="compact" />}
        <div className="rw-track">
          {screens.map((screen,i) => <button key={i} title={String(screen.key)} aria-label={'Go to slide '+(i+1)}
            onClick={()=>jump(i)}>
            <i className={i===currentScreen?'current':i<currentScreen?'past':''}/>
          </button>)}
        </div>
        <button onClick={onClose} aria-label="Close recap"><X size={22}/></button>
      </div>
      <div className="rw-story-controls rw-story-bottom">
        <button aria-label="Previous slide" disabled={!currentScreen} onClick={goToPrevious}><ChevronLeft/></button>
        <label className="fr-select">{currentScreen+1} / {totalScreens} <ChevronDown size={14}/>
          <select aria-label="Jump to chapter" value={currentScreen} onFocus={()=>setPlaying(false)} onChange={e=>{jump(+e.target.value);e.target.blur();}}>
            {screens.map((s,i)=><option value={i} key={s.key}>{i+1} · {s.key}</option>)}
          </select>
        </label>
        <button onClick={() => {if (currentScreen===totalScreens-1) setCurrentScreen(0); setPlaying(!playing);}}>
          {playing?<Pause size={16}/>:<Play size={16}/>} {playing?'Pause':'Autoplay'}
        </button>
        <button aria-label={currentScreen===totalScreens-1?'Finish':'Next slide'}
          onClick={currentScreen===totalScreens-1 ? onClose : goToNext}>{currentScreen===totalScreens-1?'Done':<ChevronRight/>}</button>
      </div>

      <div className="h-full w-full cursor-pointer" onClick={guardClick(handleClick)}
        onPointerDownCapture={e=>{if ((e.target as Element).closest('button,label,input')) setPlaying(false);}}
        onFocusCapture={()=>setPlaying(false)}>
        <AnimatePresence initial={false} custom={direction} mode="wait">
          <motion.div
            ref={screenCaptureRef}
            key={currentScreen}
            custom={direction}
            {...dragProps}
            variants={variants}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ x: { type: 'spring', stiffness: 300, damping: 30 }, opacity: { duration: 0.2 } }}
            className="rw-story-page"
          >
            <World tile={[13,0,5,10,15,4,12,2,1,6,7,11,9,8,14,3][currentScreen%16]}/>
            <div className={'rw-slide-content' + (currentScreen===0 ? ' opening' : '')}>
              {screens[currentScreen]}
            </div>
          </motion.div>
        </AnimatePresence>
      </div>

      {showCapsule && capsule?.(()=>setShowCapsule(false))}
      {showAwardsHub && updateGame && (
        <AwardsHub
          allGames={(allGames as unknown) as GameWithMetrics[]}
          rawGames={allGames}
          updateGame={updateGame}
          onClose={() => setShowAwardsHub(false)}
          initialTab="year"
          initialPeriodKey={yearAwardKey}
        />
      )}
    </motion.div>
  );
}
