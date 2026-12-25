'use client';

import type { usePurchaseQueue } from '../hooks/usePurchaseQueue';

import { localPurchaseDate, samePurchase } from '../lib/purchase';
import { formatCurrency } from '../lib/format';
import { formatReleaseDate } from '../lib/release-date';
import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Sparkles, Loader2, Bookmark, Eye, EyeOff, Undo2, Trash2,
  AlertTriangle, X, ChevronDown, ChevronUp, Gift,
} from 'lucide-react';
import { Game, GameRecommendation, RecommendationCategory } from '../lib/types';
import { useRecommendations } from '../hooks/useRecommendations';
import { TasteProfilePanel } from './TasteProfilePanel';
import { RecommendationCard } from './RecommendationCard';
import { AskAboutGame } from './AskAboutGame';
import { RecommendationChat } from './RecommendationChat';
import { SubscriptionDropPanel } from './SubscriptionDropPanel';
import clsx from 'clsx';

type DiscoverSection = 'for-you' | 'interested' | 'ps-plus';

const CATEGORY_SECTION_TITLES: Record<RecommendationCategory, string> = {
  'because-you-loved': 'Because You Loved',
  'hidden-gem': 'Hidden Gems You Missed',
  'popular-in-genre': 'Popular in Your Genres',
  'try-something-different': 'Try Something Different',
  'general': 'Recommended For You',
};

const CATEGORY_ORDER: RecommendationCategory[] = [
  'because-you-loved',
  'hidden-gem',
  'popular-in-genre',
  'try-something-different',
  'general',
];

interface DiscoverTabProps {
  purchaseQueue: Pick<ReturnType<typeof usePurchaseQueue>, 'watchEntries' | 'deleteEntry'>;
  games: Game[];
  userId: string | null;
  onAddGame: (data: Omit<Game, 'id' | 'userId' | 'createdAt' | 'updatedAt'>) => Promise<Game>;
  onAddToQueue?: (gameId: string) => Promise<void>;
  onUpdateGame?: (id: string, updates: Partial<Game>) => Promise<Game>;
  /** Increment to jump the user straight to the PS Plus section (from the nudge banner). */
  focusPsPlusSignal?: number;
}

export function DiscoverTab({ purchaseQueue, games, userId, onAddGame, onAddToQueue, onUpdateGame, focusPsPlusSignal }: DiscoverTabProps) {
  const {
    suggested,
    interested,
    dismissed,
    loading,
    generating,
    analyzing,
    error,
    tasteProfile,
    autoProfile,
    profileOverrides,
    updateProfileOverrides,
    resetProfileOverrides,
    generate,
    analyzeGame,
    markInterested,
    markDismissed,
    markWishlisted,
    markPlayed,
    undoDismiss,
    categorizedSuggested,
    chatHistory,
    chatGenerating,
    chatError,
    sendChatMessage,
    clearChat,
  } = useRecommendations(userId, games);

  const [userPrompt, setUserPrompt] = useState('');
  const [showDismissed, setShowDismissed] = useState(false);
  const [section, setSection] = useState<DiscoverSection>('for-you');
  const [errorDismissed, setErrorDismissed] = useState(false);
  const [errorExpanded, setErrorExpanded] = useState(false);

  // Reset error dismissed state when a new error comes in
  const [lastError, setLastError] = useState<Error | null>(null);
  if (error && error !== lastError) {
    setLastError(error);
    setErrorDismissed(false);
    setErrorExpanded(false);
  }

  // Jump to the PS Plus section when the nudge banner asks us to.
  useEffect(() => {
    if (focusPsPlusSignal) setSection('ps-plus');
  }, [focusPsPlusSignal]);

  const handleGenerate = useCallback(() => {
    generate(userPrompt || undefined);
  }, [generate, userPrompt]);

  const handleAddToLibraryAsWishlist = useCallback(async (recId: string, name: string, genre?: string, platform?: string) => {
    try {
      await onAddGame({
        name,
        price: 0,
        hours: 0,
        rating: 0,
        status: 'Wishlist',
        genre: genre || undefined,
        platform: platform || undefined,
      } as Omit<Game, 'id' | 'userId' | 'createdAt' | 'updatedAt'>);
      markWishlisted(recId);
    } catch (e) {
      console.error('Failed to add wishlist game:', e);
    }
  }, [onAddGame, markWishlisted]);

  const handleAddToLibraryAsPlayed = useCallback(async (
    recId: string,
    data: { name: string; rating: number; hours?: number; price?: number; datePurchased?: string; genre?: string; platform?: string }
  ) => {
    try {
      await onAddGame({
        name: data.name,
        price: data.price || 0,
        hours: data.hours || 0,
        rating: data.rating,
        ratingConfirmed: data.rating > 0,
        status: 'Completed',
        genre: data.genre || undefined,
        platform: data.platform || undefined,
        datePurchased: data.datePurchased || undefined,
      } as Omit<Game, 'id' | 'userId' | 'createdAt' | 'updatedAt'>);
      markPlayed(recId);
    } catch (e) {
      console.error('Failed to add played game:', e);
    }
  }, [onAddGame, markPlayed]);

  const totalInterested = interested.length;
  const [addingOwned, setAddingOwned] = useState(false);
  const [queueError, setQueueError] = useState(false);
  const ownedPick = useMemo(() => {
    const candidates = games.filter(g => (g.status === 'Not Started' || g.status === 'Pick Up Later')
      && (g.queuePosition == null) && !tasteProfile.avoidGenres.includes(g.genre ?? ''));
    for (const genre of tasteProfile.topGenres) {
      const match = candidates.find(g => g.genre === genre);
      if (match) return { game: match, reason: `${genre} is one of your top genres.` };
    }
    const game = candidates.find(g => g.status === 'Pick Up Later') ?? candidates[0];
    return game && { game, reason: game.status === 'Pick Up Later' ? 'You saved this one to resume.' : 'Still unplayed in your library.' };
  }, [games, tasteProfile]);


  // Render a categorized "For You" section
  const renderCategorySection = (category: RecommendationCategory, recs: GameRecommendation[]) => {
    if (!recs || recs.length === 0) return null;

    let title = CATEGORY_SECTION_TITLES[category];
    // For "because-you-loved", show the specific game name if available
    if (category === 'because-you-loved' && recs[0]?.categoryContext) {
      title = `Because You Loved ${recs[0].categoryContext}`;
    }

    return (
      <div key={category} className="space-y-3">
        <h3 className="text-xs font-medium text-white/50">{title}</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {recs.map(rec => (
            <RecommendationCard
              key={rec.id}
              recommendation={rec}
              onInterested={() => markInterested(rec.id)}
              onWishlist={() => handleAddToLibraryAsWishlist(rec.id, rec.gameName, rec.genre, rec.platform)}
              onPlayed={() => markPlayed(rec.id)}
              onDismiss={() => markDismissed(rec.id)}
              onAddToLibrary={(data) => handleAddToLibraryAsPlayed(rec.id, data)}
            />
          ))}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* Error Banner */}
      {error && !errorDismissed && (
        <div className="bg-red-500/10 border border-red-500/20 rounded-xl p-3 space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2">
              <AlertTriangle size={14} className="text-red-400 mt-0.5 shrink-0" />
              <div className="text-xs text-red-300/80">
                Something went wrong. Tap &quot;Details&quot; to see the full error.
              </div>
            </div>
            <button
              onClick={() => setErrorDismissed(true)}
              className="text-red-400/50 hover:text-red-400 shrink-0"
            >
              <X size={14} />
            </button>
          </div>
          <button
            onClick={() => setErrorExpanded(!errorExpanded)}
            className="flex items-center gap-1 text-[10px] text-red-400/50 hover:text-red-400/80 transition-colors"
          >
            {errorExpanded ? <ChevronUp size={10} /> : <ChevronDown size={10} />}
            {errorExpanded ? 'Hide' : 'Details'}
          </button>
          {errorExpanded && (
            <pre className="text-[10px] text-red-300/60 bg-black/20 rounded-lg p-2 overflow-x-auto whitespace-pre-wrap break-all max-h-48 overflow-y-auto">
              {error.message}
              {error.stack && `\n\n${error.stack}`}
            </pre>
          )}
        </div>
      )}

      {/* Sub-tab navigation */}
      <div className="flex items-center gap-1 bg-white/[0.02] rounded-lg p-1">
        <button
          onClick={() => setSection('for-you')}
          className={clsx(
            'flex-1 flex items-center justify-center gap-1 px-1 sm:px-3 py-2 rounded-md text-xs font-medium transition-all',
            section === 'for-you'
              ? 'bg-purple-500/10 text-purple-300 border border-purple-500/20'
              : 'text-white/40 hover:text-white/60'
          )}
        >
          <Sparkles size={12} />
          For You
          {suggested.length > 0 && (
            <span className="text-[10px] opacity-60">({suggested.length})</span>
          )}
        </button>
        <button
          onClick={() => setSection('interested')}
          className={clsx(
            'flex-1 flex items-center justify-center gap-1 px-1 sm:px-3 py-2 rounded-md text-xs font-medium transition-all',
            section === 'interested'
              ? 'bg-blue-500/10 text-blue-300 border border-blue-500/20'
              : 'text-white/40 hover:text-white/60'
          )}
        >
          <Bookmark size={12} />
          Saved
          {totalInterested > 0 && (
            <span className="text-[10px] opacity-60">({totalInterested})</span>
          )}
        </button>
        <button
          onClick={() => setSection('ps-plus')}
          className={clsx(
            'flex-1 flex items-center justify-center gap-1 px-1 sm:px-3 py-2 rounded-md text-xs font-medium transition-all',
            section === 'ps-plus'
              ? 'bg-indigo-500/10 text-indigo-300 border border-indigo-500/20'
              : 'text-white/40 hover:text-white/60'
          )}
        >
          <Gift size={12} />
          PS Plus
        </button>
      </div>

      {/* ── For You Tab ─────────────────────────────────── */}
      {section === 'for-you' && (
        <div className="space-y-6">
          {ownedPick && (
            <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-300/15 bg-emerald-400/[0.06] p-4">
              <div className="min-w-0 flex-[1_1_12rem]">
                <h3 className="text-xs font-medium text-emerald-300">Already in your library</h3>
                <p className="mt-1 break-words text-base font-semibold text-white">{ownedPick.game.name}</p>
                <p className="mt-1 text-xs text-white/65">{ownedPick.reason}</p>
              </div>
              {onAddToQueue && (
                <button disabled={addingOwned} onClick={async () => {
                  setAddingOwned(true);
                  setQueueError(false);
                  try { await onAddToQueue(ownedPick.game.id); }
                  catch { setQueueError(true); }
                  finally { setAddingOwned(false); }
                }} className="min-h-10 rounded-lg bg-emerald-500/15 px-3 text-xs font-medium text-emerald-200 disabled:opacity-50">
                  {addingOwned ? 'Adding…' : 'Add to Up Next'}
                </button>
              )}
              {queueError && <p role="alert" className="text-xs text-amber-300">Couldn’t update Up Next. Try again.</p>}
            </section>
          )}

          {/* Generate button */}
          <button
            onClick={handleGenerate}
            disabled={generating || games.length === 0}
            className={clsx(
              'w-full flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-medium transition-all',
              generating || games.length === 0
                ? 'bg-white/5 text-white/20 cursor-not-allowed'
                : 'bg-gradient-to-r from-purple-500/20 to-blue-500/20 text-purple-300 hover:from-purple-500/30 hover:to-blue-500/30 border border-purple-500/10 hover:border-purple-500/20'
            )}
          >
            {generating ? (
              <>
                <Loader2 size={14} className="animate-spin" />
                Finding games you&apos;d love...
              </>
            ) : (
              <>
                <Sparkles size={14} />
                {suggested.length > 0 ? 'Get More Recommendations' : 'Generate Recommendations'}
              </>
            )}
          </button>

          {games.length === 0 && (
            <p className="text-center text-xs text-white/25 -mt-2">
              Add some games to your library first so we can learn your taste
            </p>
          )}

          {/* Categorized sections */}
          {Object.keys(categorizedSuggested).length > 0 ? (
            CATEGORY_ORDER.map(cat =>
              categorizedSuggested[cat]
                ? renderCategorySection(cat, categorizedSuggested[cat])
                : null
            )
          ) : suggested.length > 0 ? (
            // Fallback: uncategorized grid
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {suggested.map(rec => (
                <RecommendationCard
                  key={rec.id}
                  recommendation={rec}
                  onInterested={() => markInterested(rec.id)}
                  onWishlist={() => handleAddToLibraryAsWishlist(rec.id, rec.gameName, rec.genre, rec.platform)}
                  onPlayed={() => markPlayed(rec.id)}
                  onDismiss={() => markDismissed(rec.id)}
                  onAddToLibrary={(data) => handleAddToLibraryAsPlayed(rec.id, data)}
                />
              ))}
            </div>
          ) : !generating && games.length > 0 ? (
            <div className="text-center py-12">
              <Sparkles size={32} className="mx-auto mb-3 text-white/10" />
              <p className="text-white/30 text-sm">No recommendations yet</p>
              <p className="text-white/20 text-xs mt-1">Hit the button above to get personalized game suggestions</p>
            </div>
          ) : null}
          <details className="rounded-xl border border-white/10 p-3">
            <summary className="cursor-pointer text-sm font-medium text-purple-200">Ask the Assistant or adjust your taste profile</summary>
            <div className="mt-3 space-y-4">
              {/* Ask About a Game */}
              <AskAboutGame onAnalyze={analyzeGame} analyzing={analyzing} />

              {/* Taste Profile Panel (collapsible) */}
              <TasteProfilePanel
                profile={tasteProfile}
                autoProfile={autoProfile}
                overrides={profileOverrides}
                onUpdateOverrides={updateProfileOverrides}
                onReset={resetProfileOverrides}
                userPrompt={userPrompt}
                onUserPromptChange={setUserPrompt}
              />

              {/* Chat interface */}
              <RecommendationChat
                chatHistory={chatHistory}
                chatGenerating={chatGenerating}
                chatError={chatError}
                onSend={sendChatMessage}
                onClear={clearChat}
                hasGames={games.length > 0}
              />

            </div>
          </details>
        </div>
      )}

      {/* ── Interested / Saved Tab ─────────────────────────── */}
      {section === 'interested' && (
        <div className="space-y-6">
          {/* Interested section (released games saved) */}
          {interested.length > 0 && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {interested.map(rec => {
                  const watch = purchaseQueue.watchEntries.find(entry => samePurchase(entry, rec));
                  const prior = watch?.priceHistory?.filter(item => item.price !== watch.currentPrice)
                    .sort((a, b) => a.date.localeCompare(b.date)).at(-1);
                  const saved = rec.respondedAt?.slice(0, 10);
                  const releasedSince = rec.releaseDate && saved && rec.releaseDate > saved && rec.releaseDate <= localPurchaseDate();
                  return (
                  <div key={rec.id} className="bg-white/[0.03] border border-blue-500/10 rounded-xl overflow-hidden">
                    {/* Thumbnail */}
                    <div className="relative flex min-h-28 items-end bg-gradient-to-br from-blue-900/30 to-purple-900/30">
                      {rec.thumbnail ? (
                        <img src={rec.thumbnail} alt={rec.gameName} className="absolute inset-0 w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">
                          <span className="text-3xl opacity-20">🎮</span>
                        </div>
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                      <div className="relative w-full break-words p-3 pt-10">
                        <h3 className="text-white font-semibold text-sm">{rec.gameName}</h3>
                        <div className="flex items-center gap-2 mt-0.5 text-[10px] text-white/50">
                          {rec.genre && <span>{rec.genre}</span>}
                          {rec.platform && <><span className="text-white/20">·</span><span>{rec.platform}</span></>}
                        </div>
                      </div>
                    </div>
                    <div className="p-3 space-y-2">
                      <p className="text-xs leading-5 text-white/75">{rec.anticipationNote || rec.aiReason || rec.categoryContext || 'Saved from your recommendations'}</p>
                      <div className="space-y-1 text-xs text-white/60">
                        {saved && <p>Saved {formatReleaseDate(saved)}</p>}
                        {rec.releaseDate && <p>{releasedSince ? 'Released since you saved it' : 'Release'} · {formatReleaseDate(rec.releaseDate)}</p>}
                        {watch?.currentPrice != null ? (
                          <p className="text-emerald-200">Tracked price {formatCurrency(watch.currentPrice)}
                            {prior && ` · previously ${formatCurrency(prior.price)}`}
                            {watch.targetPrice != null && ` · target ${formatCurrency(watch.targetPrice)}`}
                          </p>
                        ) : <p>{rec.estimatedPrice != null ? `Estimated price ${formatCurrency(rec.estimatedPrice)}` : 'No price tracked yet'}</p>}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => handleAddToLibraryAsWishlist(rec.id, rec.gameName, rec.genre, rec.platform)}
                          className="flex-1 py-1.5 rounded-lg bg-purple-500/10 text-purple-400/70 text-xs font-medium hover:bg-purple-500/20 transition-colors"
                        >
                          Add to Wishlist
                        </button>
                        <button
                          aria-label={`Remove ${rec.gameName} from Saved`}
                          onClick={() => markDismissed(rec.id)}
                          className="py-1.5 px-2.5 rounded-lg bg-white/5 text-white/25 text-xs hover:bg-red-500/10 hover:text-red-400 transition-colors"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </div>
                  </div>
                ); })}
              </div>
            </div>
          )}

          {/* Empty state */}
          {totalInterested === 0 && (
            <div className="text-center py-12">
              <Bookmark size={32} className="mx-auto mb-3 text-white/10" />
              <p className="text-white/30 text-sm">No saved recommendations yet</p>
              <p className="text-white/20 text-xs mt-1">
                Mark games as &quot;Interested&quot; to save them here
              </p>
            </div>
          )}
        </div>
      )}

      {/* ── PS Plus Free Games Tab ─────────────────────────── */}
      {section === 'ps-plus' && (
        <SubscriptionDropPanel
          purchaseQueue={purchaseQueue}
          games={games}
          userId={userId}
          onAddGame={onAddGame}
          onAddToQueue={onAddToQueue || (async () => {})}
          onUpdateGame={onUpdateGame || (async (_id, _u) => ({} as Game))}
        />
      )}

      {/* Dismissed section (always visible at bottom, any tab) */}
      {dismissed.length > 0 && (
        <div>
          <button
            onClick={() => setShowDismissed(!showDismissed)}
            className="flex items-center gap-1.5 text-xs text-white/20 hover:text-white/40 transition-colors"
          >
            {showDismissed ? <EyeOff size={10} /> : <Eye size={10} />}
            {showDismissed ? 'Hide' : 'Show'} dismissed ({dismissed.length})
          </button>
          {showDismissed && (
            <div className="mt-2 space-y-1.5">
              {dismissed.map(rec => (
                <div
                  key={rec.id}
                  className="flex items-center justify-between px-3 py-2 bg-white/[0.02] rounded-lg"
                >
                  <span className="text-xs text-white/25 line-through">{rec.gameName}</span>
                  <button
                    onClick={() => undoDismiss(rec.id)}
                    className="flex items-center gap-1 text-[10px] text-white/20 hover:text-white/50 transition-colors"
                  >
                    <Undo2 size={10} /> Undo
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
