'use client';

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, ChevronLeft, ChevronRight, Play, Pause } from 'lucide-react';
import { World, GameArt, Sparkles } from './RewindArcade';
import { categories } from '../lib/rewind';
import { ShareButton } from './ShareButton';
import { Game } from '../lib/types';
import { YearInReviewFullData } from '../lib/calculations';
import { generateYearBlurbs, YearAIBlurbType, AIBlurbResult } from '../lib/ai-game-service';
import { useAwards, awardYearKey, awardQuarterKey } from '../hooks/useAwards';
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
import { YearPersonalityEvolutionScreen } from './story-screens/YearPersonalityEvolutionScreen';
import { YearAIBlurbScreen } from './story-screens/YearAIBlurbScreen';
import { YearClosingScreen } from './story-screens/YearClosingScreen';
import { useStorySwipe } from '../hooks/useStorySwipe';

interface YearStoryModeProps {
  data: YearInReviewFullData;
  allGames: Game[];
  onClose: () => void;
  onAwards?: () => void;
  yearTitle?: string;
  chapterTitles?: Record<string, string>;
  updateGame?: (id: string, updates: Partial<Game>) => Promise<Game>;
}

export function YearStoryMode({ data, allGames, onClose, onAwards, yearTitle, chapterTitles, updateGame }: YearStoryModeProps) {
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
        const blurbs = await generateYearBlurbs(data.year, data.topGame?.game.name || null, data.totalHours, data.topGenre, data.completedGames.length, data.totalSpent);
        setAiBlurbs(blurbs);
      } catch { /* silent */ }
      finally { setIsLoadingAI(false); }
    };
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const champion = allGames.find(g => g.id === yearPicks.game_of_year);
  const screens = [
    // ─── ACT 1: THE YEAR OPENS ───
    <YearTitleScreen key="title" data={data} yearTitle={yearTitle} />,
    <YearInNumbersScreen key="numbers" data={data} />,
    <YearAIBlurbScreen key="ai-opening" blurb={aiBlurbs['year-opening']?.text || null} type="year-opening" isLoading={isLoadingAI && !aiBlurbs['year-opening']} year={data.year} />,
    <YearChaptersScreen key="chapters" data={data} chapterTitles={chapterTitles} />,

    // ─── ACT 2: THE HALL OF FAME ───
    data.topGame ? <YearGameOfYearScreen key="goty" data={data} /> : null,
    data.top10Games.length >= 3 ? <YearTop10Screen key="top10" data={data} /> : null,
    data.genreBreakdown.length > 0 ? <YearGenreScreen key="genre" data={data} /> : null,
    data.peakMonth ? <YearBestMonthScreen key="best-month" data={data} /> : null,
    <YearCompletionWallScreen key="completions" data={data} />,

    // ─── ACT 3: MONEY & MILESTONES ───
    <YearMoneyScreen key="money" data={data} />,
    data.plotTwists.length > 0 ? <YearPlotTwistsScreen key="plot-twists" data={data} /> : null,
    <YearPersonalityEvolutionScreen key="personality" data={data} />,

    // ─── ACT 4: HOT TAKE ───
    aiBlurbs['year-hot-take']?.text ? (
      <YearAIBlurbScreen key="hot-take" blurb={aiBlurbs['year-hot-take']?.text || null} type="year-hot-take" isLoading={isLoadingAI && !aiBlurbs['year-hot-take']} year={data.year} />
    ) : null,

    // ─── ACT 5: AWARDS & EPILOGUE ───
    data.gamesPlayed.length > 0 ? (
      <AwardsSummaryCard
        key="awards"
        periodType="year"
        periodLabel={`${data.year} Awards`}
        picks={awardPickInfos}
        totalCategories={awardPickInfos.length}
        onOpenAwardsHub={onAwards ?? (() => setShowAwardsHub(true))}
      />
    ) : null,
    champion && (
      <div key="champion" className="rw-winner relative max-w-md w-full text-center">
        <Sparkles celebrate/>
        <p className="rw-caption">★　Game of the Year　★</p>
        <div className="rw-square mx-auto my-6" style={{width:'55%'}}><GameArt game={champion}/></div>
        <h2 className="rw-title">{champion.name}</h2>
      </div>
    ),
    <YearAIBlurbScreen key="ai-closing" blurb={aiBlurbs['year-closing']?.text || null} type="year-closing" isLoading={isLoadingAI && !aiBlurbs['year-closing']} year={data.year} />,
    <YearClosingScreen key="closing" data={data} yearTitle={yearTitle} />,
  ].filter(Boolean);

  totalScreensRef.current = screens.length;
  const totalScreens = screens.length;
  useEffect(() => {
    if (!playing || showAwardsHub) return;
    if (currentScreen >= totalScreens - 1) { setPlaying(false); return; }
    const timer = window.setTimeout(goToNext, 7500);
    return () => window.clearTimeout(timer);
  }, [playing,currentScreen,totalScreens,showAwardsHub,goToNext]);

  useEffect(() => {
    const handleKeyPress = (e: KeyboardEvent) => {
      if (showAwardsHub || (e.key === ' ' && e.target instanceof HTMLButtonElement)) return;
      if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); goToNext(); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); goToPrevious(); }
      else if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyPress);
    return () => window.removeEventListener('keydown', handleKeyPress);
  }, [goToNext, goToPrevious, onClose, showAwardsHub]);

  // Lock body scroll while modal is open
  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = ''; };
  }, []);

  // Swipe navigation (mobile) — swipe left/right to move between screens
  const { dragProps, guardClick } = useStorySwipe(goToNext, goToPrevious);

  const handleClick = (e: React.MouseEvent<HTMLDivElement>) => {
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
        <ShareButton targetRef={screenCaptureRef} filename={`year-recap-${data.year}-${currentScreen + 1}`} variant="compact" />
        <div className="rw-track">
          {screens.map((_,i) => <button key={i} aria-label={'Go to slide '+(i+1)}
            onClick={()=>{setDirection(i>currentScreen?1:-1);setCurrentScreen(i);}}>
            <i className={i===currentScreen?'current':i<currentScreen?'past':''}/>
          </button>)}
        </div>
        <button onClick={onClose} aria-label="Close recap"><X size={22}/></button>
      </div>
      <div className="rw-story-controls rw-story-bottom">
        <button aria-label="Previous slide" disabled={!currentScreen} onClick={goToPrevious}><ChevronLeft/></button>
        <span>{currentScreen+1} / {totalScreens}</span>
        <button onClick={() => {if (currentScreen===totalScreens-1) setCurrentScreen(0); setPlaying(!playing);}}>
          {playing?<Pause size={16}/>:<Play size={16}/>} {playing?'Pause':'Autoplay'}
        </button>
        <button aria-label={currentScreen===totalScreens-1?'Finish':'Next slide'}
          onClick={currentScreen===totalScreens-1 ? onClose : goToNext}>{currentScreen===totalScreens-1?'Done':<ChevronRight/>}</button>
      </div>

      <div className="h-full w-full cursor-pointer" onClick={guardClick(handleClick)}>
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
