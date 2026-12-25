'use client';

import { useState, useEffect, useRef } from 'react';
import { X, Search, Loader2, Star, Calendar, Check, ShoppingCart, AlertTriangle, Sparkles, Zap, RefreshCw, Library } from 'lucide-react';
import { searchRAWGGames, RAWGGameData } from '../lib/rawg-api';
import { PurchaseQueueEntry, Game } from '../lib/types';
import { getImpulseCheckData, getSuggestedTargetPrice } from '../lib/calculations';
import { fetchCheapestPrice } from '../lib/price-fetch';
import { samePurchase } from '../lib/purchase';
import { BuyPlanFields } from './BuyPlanFields';
import { planDraft, planUpdate } from '../lib/buy-plan';
import { localPurchaseDate } from '../lib/purchase';
import clsx from 'clsx';

const PLATFORMS = ['PS5', 'PS4', 'Xbox Series', 'Xbox One', 'Switch', 'PC', 'Other'];

interface Props {
  onAdd: (data: Omit<PurchaseQueueEntry, 'id' | 'userId' | 'createdAt' | 'updatedAt'>) => Promise<unknown>;
  onClose: () => void;
  nextPriority: number;
  initialWishlist?: Game;
  wishlistGames?: Game[];
  allGames?: Game[];
  existingEntries: PurchaseQueueEntry[];
}

function formatRelease(date: string | undefined): string {
  if (!date) return 'TBA';
  try {
    return new Date(date).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
  } catch {
    return date;
  }
}

function isUpcoming(date: string | undefined): boolean {
  if (!date) return false;
  return new Date(date) > new Date();
}

export function AddToBuyQueueModal({ initialWishlist, onAdd, onClose, nextPriority, wishlistGames = [], allGames = [], existingEntries }: Props) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<RAWGGameData[]>([]);
  const [searching, setSearching] = useState(false);
  const [selected, setSelected] = useState<(RAWGGameData & { gameId?: string }) | null>(null);
  const [customName, setCustomName] = useState('');
  const [fetchingPrice, setFetchingPrice] = useState(false);
  const [fetchMsg, setFetchMsg] = useState<string | null>(null);

  // Form fields
  const [platform, setPlatform] = useState('PS5');
  const [genre, setGenre] = useState('');
  const [plan, setPlan] = useState(() => planDraft());
  const isDayOneBuy = plan.decision === 'now';
  const [targetPrice, setTargetPrice] = useState('');
  const [currentPrice, setCurrentPrice] = useState('');
  const [msrpEstimate, setMsrpEstimate] = useState('');
  const [releaseDate, setReleaseDate] = useState('');
  const [notes, setNotes] = useState('');
  const [saveFailed, setSaveFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showWishlistImport, setShowWishlistImport] = useState(false);

  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (initialWishlist) handleWishlistImport(initialWishlist);
    else inputRef.current?.focus();
  }, [initialWishlist]);

  useEffect(() => {
    if (query.length < 2 || selected?.name === query) {
      setResults([]);
      return;
    }
    if (searchTimer.current) clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await searchRAWGGames(query, 8);
        setResults(res);
      } finally {
        setSearching(false);
      }
    }, 400);
    return () => { if (searchTimer.current) clearTimeout(searchTimer.current); };
  }, [query, selected]);

  const handleSelect = (game: RAWGGameData) => {
    setSelected(game);
    setQuery(game.name);
    setResults([]);
    if (game.released) setReleaseDate(game.released);
  };

  const handleWishlistImport = (wg: Game) => {
    setSelected({
      gameId: wg.id,
      id: wg.rawgId ?? 0,
      name: wg.name,
      backgroundImage: wg.thumbnail || null,
      rating: wg.rawgRating ?? 0,
      released: wg.releaseDate ?? '',
      metacritic: wg.metacriticScore ?? null,
    });
    setQuery(wg.name);
    setReleaseDate(wg.releaseDate ?? '');
    if (wg.platform) setPlatform(wg.platform);
    if (wg.genre) setGenre(wg.genre);
    if (wg.price > 0) setTargetPrice(String(wg.price));
    setShowWishlistImport(false);
  };

  const update = planUpdate(plan, Number(msrpEstimate), targetPrice ? Number(targetPrice) : undefined);
  const invalid = !update || [targetPrice, currentPrice, msrpEstimate].some(value => Number(value) < 0);
  const handleSubmit = async () => {
    const name = selected?.name || customName.trim() || query.trim();
    if (!name || saving || queueDuplicate || invalid || !update) return;

    setSaveFailed(false);
    setSaving(true);
    try {
      await onAdd({
        gameName: name,
        gameId: selected?.gameId,
        rawgId: selected?.id || undefined,
        thumbnail: selected?.backgroundImage || undefined,
        platform,
        genre: genre || undefined,
        releaseDate: releaseDate || selected?.released || undefined,
        metacriticScore: selected?.metacritic || undefined,
        rawgRating: selected?.rating || undefined,
        ...update,
        priceHistory: currentPrice ? [{ date: localPurchaseDate(), price: Number(currentPrice) }] : [],
        currentPrice: currentPrice ? parseFloat(currentPrice) : undefined,
        msrpEstimate: msrpEstimate ? parseFloat(msrpEstimate) : undefined,
        notes: notes.trim() || undefined,
        priority: nextPriority,
        purchased: false,
        addedAt: new Date().toISOString(),
      });
      onClose();
    } catch {
      setSaveFailed(true);
    } finally {
      setSaving(false);
    }
  };

  const displayName = selected?.name || query.trim();

  // Duplicate / already-owned guard (C3)
  const checkName = (selected?.name || customName.trim() || query.trim()).toLowerCase();
  const ownedDuplicate = checkName.length > 1
    ? allGames.find(g => g.name.toLowerCase() === checkName && g.status !== 'Wishlist')
    : undefined;
  const queueDuplicate = existingEntries.some(entry => !entry.purchased && samePurchase(entry, {
    gameName: checkName, platform, gameId: selected?.gameId, rawgId: selected?.id,
  }));

  // Live price lookup (B3)
  const handleFetchPrice = async () => {
    const name = selected?.name || customName.trim() || query.trim();
    if (!name) return;
    setFetchingPrice(true);
    setFetchMsg(null);
    try {
      const result = await fetchCheapestPrice(name);
      if (result) {
        if (platform !== 'PC' || result.title.trim().toLowerCase() !== name.trim().toLowerCase()) {
          setFetchMsg(`PC reference · ${result.title} $${result.price} · price unchanged`);
          return;
        }
        setCurrentPrice(result.price.toString());
        setFetchMsg(`${result.source}: $${result.price}`);
      } else {
        setFetchMsg('No price found — enter manually');
      }
    } catch {
      setFetchMsg('Lookup failed — enter manually');
    } finally {
      setFetchingPrice(false);
    }
  };

  // Impulse check (Feature #8)
  const impulseCheck = isDayOneBuy && allGames.length > 0 ? getImpulseCheckData(allGames) : null;

  // Smart price suggestion (Feature #9)
  const priceSuggestion = allGames.length > 0 && !targetPrice
    ? getSuggestedTargetPrice(
        { genre: genre || undefined, msrpEstimate: msrpEstimate ? parseFloat(msrpEstimate) : undefined } as PurchaseQueueEntry,
        allGames
      )
    : null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm">
      <div className="bg-[#1a1a2e] border border-white/10 rounded-t-2xl sm:rounded-2xl w-full sm:max-w-lg max-h-[90vh] overflow-y-auto animate-bottom-sheet-up sm:animate-none">
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-white/5 sticky top-0 bg-[#1a1a2e] z-10">
          <div className="flex items-center gap-2">
            <ShoppingCart size={18} className="text-emerald-400" />
            <h2 className="text-white font-semibold">Add to Buy Queue</h2>
          </div>
          <div className="flex items-center gap-2">
            {wishlistGames.length > 0 && (
              <button
                onClick={() => setShowWishlistImport(!showWishlistImport)}
                className="text-xs text-purple-400 hover:text-purple-300 transition-colors px-2 py-1 rounded bg-purple-500/10"
              >
                From Wishlist
              </button>
            )}
            <button onClick={onClose} className="text-white/40 hover:text-white/70 transition-colors">
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="p-5 space-y-5">
          {/* Wishlist import dropdown */}
          {showWishlistImport && wishlistGames.length > 0 && (
            <div className="bg-white/[0.03] border border-white/10 rounded-xl overflow-hidden">
              <div className="px-3 py-2 border-b border-white/5">
                <p className="text-xs text-white/40">Select from wishlist</p>
              </div>
              <div className="max-h-48 overflow-y-auto">
                {wishlistGames.map((wg) => (
                  <button
                    key={wg.id}
                    onClick={() => handleWishlistImport(wg)}
                    className="w-full flex items-center gap-3 px-3 py-2.5 hover:bg-white/5 transition-colors text-left"
                  >
                    {wg.thumbnail ? (
                      <img src={wg.thumbnail} alt="" className="w-8 h-6 rounded object-cover flex-shrink-0" />
                    ) : (
                      <div className="w-8 h-6 rounded bg-white/5 flex-shrink-0" />
                    )}
                    <span className="text-sm text-white/80 truncate">{wg.name}</span>
                    {wg.platform && <span className="text-xs text-white/30 ml-auto">{wg.platform}</span>}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Search */}
          <div>
            <label className="text-xs text-white/40 mb-1.5 block">Search game</label>
            <div className="relative">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-white/30" />
              <input
                ref={inputRef}
                value={query}
                onChange={e => { setQuery(e.target.value); setSelected(null); }}
                placeholder="Type a game name..."
                className="w-full bg-white/5 border border-white/10 rounded-xl pl-9 pr-4 py-2.5 text-sm text-white placeholder-white/30 focus:outline-none focus:border-white/20"
              />
              {searching && (
                <Loader2 size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-white/30 animate-spin" />
              )}
            </div>

            {/* Search results */}
            {results.length > 0 && (
              <div className="mt-1.5 bg-[#0f0f1e] border border-white/10 rounded-xl overflow-hidden max-h-60 overflow-y-auto">
                {results.map(game => (
                  <button
                    key={game.id}
                    onClick={() => handleSelect(game)}
                    className="w-full flex items-center gap-3 px-3 py-2.5 hover:bg-white/5 transition-colors text-left"
                  >
                    {game.backgroundImage ? (
                      <img src={game.backgroundImage} alt="" className="w-10 h-7 rounded object-cover flex-shrink-0" />
                    ) : (
                      <div className="w-10 h-7 rounded bg-white/5 flex-shrink-0" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="text-sm text-white/90 truncate">{game.name}</div>
                      <div className="flex items-center gap-2 mt-0.5">
                        {game.released && (
                          <span className="text-[11px] text-white/30 flex items-center gap-1">
                            <Calendar size={9} />
                            {isUpcoming(game.released) ? `Coming ${formatRelease(game.released)}` : formatRelease(game.released)}
                          </span>
                        )}
                        {game.metacritic && (
                          <span className="text-[11px] text-white/30 flex items-center gap-1">
                            <Star size={9} />
                            {game.metacritic}
                          </span>
                        )}
                      </div>
                    </div>
                    {isUpcoming(game.released) && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-purple-500/20 text-purple-400 flex-shrink-0">
                        Upcoming
                      </span>
                    )}
                  </button>
                ))}
              </div>
            )}

            {/* Selected game preview */}
            {selected && (
              <div className="mt-3 flex items-center gap-3 p-3 bg-emerald-500/5 border border-emerald-500/20 rounded-xl">
                {selected.backgroundImage && (
                  <img src={selected.backgroundImage} alt="" className="w-12 h-8 rounded object-cover flex-shrink-0" />
                )}
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium text-white/90 truncate">{selected.name}</div>
                  <div className="flex items-center gap-2 mt-0.5">
                    {(releaseDate || selected.released) && (
                      <span className="text-[11px] text-white/40">
                        {isUpcoming(releaseDate || selected.released)
                          ? `Releases ${formatRelease(releaseDate || selected.released)}`
                          : `Released ${formatRelease(releaseDate || selected.released)}`}
                      </span>
                    )}
                    {selected.metacritic && (
                      <span className="text-[11px] text-white/40">MC: {selected.metacritic}</span>
                    )}
                  </div>
                </div>
                <Check size={14} className="text-emerald-400 flex-shrink-0" />
              </div>
            )}
          </div>

          {/* Platform */}
          <div>
            <label className="text-xs text-white/40 mb-1.5 block">Platform</label>
            <div className="flex flex-wrap gap-1.5">
              {PLATFORMS.map(p => (
                <button
                  key={p}
                  onClick={() => setPlatform(p)}
                  className={clsx(
                    'px-3 py-1.5 rounded-lg text-xs transition-all',
                    platform === p
                      ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                      : 'bg-white/5 text-white/40 border border-transparent hover:text-white/60'
                  )}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>

          {/* Genre (manual input) */}
          <div>
            <label className="text-xs text-white/40 mb-1.5 block">Genre (optional)</label>
            <input
              type="text"
              value={genre}
              onChange={e => setGenre(e.target.value)}
              placeholder="e.g. RPG, Action, Sports..."
              className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white placeholder-white/20 focus:outline-none focus:border-white/20"
            />
          </div>

          {/* Release date — manual input (New feature) */}
          <div>
            <label className="text-xs text-white/40 mb-1.5 block">Release Date</label>
            <input
              type="date"
              value={releaseDate}
              onChange={e => setReleaseDate(e.target.value)}
              className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-white/20"
            />
            <p className="text-[10px] text-white/15 mt-1">
              {releaseDate ? (isUpcoming(releaseDate) ? 'Upcoming release' : 'Already released') : 'Leave blank if TBA'}
            </p>
          </div>

          {/* Impulse Check Warning (Feature #8) */}
          {impulseCheck && isDayOneBuy && impulseCheck.dayOneCount > 0 && (
            <div className={clsx(
              'p-3 rounded-xl border text-xs space-y-1.5',
              impulseCheck.dayOneUnplayedPct > 40
                ? 'bg-amber-500/5 border-amber-500/20'
                : 'bg-emerald-500/5 border-emerald-500/20'
            )}>
              <div className="flex items-center gap-1.5 font-medium">
                {impulseCheck.dayOneUnplayedPct > 40
                  ? <AlertTriangle size={12} className="text-amber-400" />
                  : <Sparkles size={12} className="text-emerald-400" />
                }
                <span className={impulseCheck.dayOneUnplayedPct > 40 ? 'text-amber-400' : 'text-emerald-400'}>
                  Impulse Check
                </span>
              </div>
              <p className="text-white/40 leading-relaxed">{impulseCheck.verdict}</p>
              <div className="flex items-center gap-3 text-[11px] text-white/30">
                <span>{impulseCheck.dayOneCount} full-price buys</span>
                <span>Avg {impulseCheck.dayOneAvgRating.toFixed(1)}/10</span>
                <span>{impulseCheck.dayOneUnplayedPct.toFixed(0)}% barely played</span>
              </div>
            </div>
          )}

          {saveFailed && <p role="alert" className="text-xs text-red-300">Couldn’t save this game. Try again.</p>}
          {/* Duplicate / owned guard (C3) */}
          {(ownedDuplicate || queueDuplicate) && (
            <div className="flex items-center gap-2 p-3 rounded-xl border border-amber-500/20 bg-amber-500/[0.06] text-xs">
              {ownedDuplicate ? <Library size={13} className="text-amber-400 flex-shrink-0" /> : <AlertTriangle size={13} className="text-amber-400 flex-shrink-0" />}
              <span className="text-amber-400/90">
                {ownedDuplicate
                  ? `You already own "${ownedDuplicate.name}" in your library.`
                  : 'This game is already in your buy queue.'}
              </span>
            </div>
          )}

          {/* Prices */}
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="text-xs text-white/40 mb-1.5 block">MSRP</label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-white/30 text-sm">$</span>
                <input
                  type="number"
                  value={msrpEstimate}
                  onChange={e => setMsrpEstimate(e.target.value)}
                  placeholder="Optional"
                  min="0"
                  className="w-full bg-white/5 border border-white/10 rounded-lg pl-7 pr-2 py-2 text-sm text-white focus:outline-none focus:border-white/20"
                />
              </div>
            </div>
            <div>
              <label className="text-xs text-white/40 mb-1.5 block">Seen at</label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-white/30 text-sm">$</span>
                <input
                  type="number"
                  value={currentPrice}
                  onChange={e => setCurrentPrice(e.target.value)}
                  placeholder="—"
                  min="0"
                  className="w-full bg-white/5 border border-white/10 rounded-lg pl-7 pr-2 py-2 text-sm text-white focus:outline-none focus:border-white/20"
                />
              </div>
            </div>
            <div>
              <label className="text-xs text-white/40 mb-1.5 block">Buy at</label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-white/30 text-sm">$</span>
                <input
                  type="number"
                  value={plan.percent ? update?.targetPrice ?? '' : targetPrice}
                  onChange={e => { setPlan({ ...plan, percent: '' }); setTargetPrice(e.target.value); }}
                  placeholder="—"
                  min="0"
                  className="w-full bg-white/5 border border-white/10 rounded-lg pl-7 pr-2 py-2 text-sm text-white focus:outline-none focus:border-white/20"
                />
              </div>
            </div>
          </div>

          <BuyPlanFields plan={plan} change={setPlan} msrp={Number(msrpEstimate)} target={targetPrice ? Number(targetPrice) : undefined} />

          {/* Smart price suggestion (Feature #9) */}
          {priceSuggestion && !targetPrice && !plan.percent && (
            <button
              onClick={() => setTargetPrice(priceSuggestion.suggestedPrice.toString())}
              className="w-full flex items-center gap-2 px-3 py-2 rounded-lg bg-purple-500/[0.08] border border-purple-500/15 text-xs transition-all hover:bg-purple-500/15"
            >
              <Sparkles size={12} className="text-purple-400 flex-shrink-0" />
              <span className="text-white/40 flex-1 text-left">
                Suggested: <span className="text-purple-400 font-medium">${priceSuggestion.suggestedPrice}</span>
                {' '}<span className="text-white/25">— {priceSuggestion.reasoning}</span>
              </span>
            </button>
          )}

          {/* Live price lookup (B3) */}
          <div className="-mt-2 flex items-center gap-2">
            <button
              onClick={handleFetchPrice}
              disabled={fetchingPrice || !displayName}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 disabled:opacity-40 text-[11px] text-white/50 transition-all"
            >
              <RefreshCw size={11} className={clsx(fetchingPrice && 'animate-spin')} />
              Check PC price
            </button>
            {fetchMsg ? (
              <span className="text-[11px] text-white/40">{fetchMsg}</span>
            ) : (
              <span className="text-[11px] text-white/20">or enter prices manually</span>
            )}
          </div>

          {/* Notes */}
          <div>
            <label className="text-xs text-white/40 mb-1.5 block">Notes (optional)</label>
            <textarea
              value={notes}
              onChange={e => setNotes(e.target.value)}
              placeholder="e.g. Wait for Black Friday, get physical edition..."
              rows={2}
              className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white placeholder-white/20 focus:outline-none focus:border-white/20 resize-none"
            />
          </div>

          {/* Submit */}
          <button
            onClick={handleSubmit}
            disabled={invalid || saving || queueDuplicate || !displayName}
            className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 disabled:cursor-not-allowed text-white font-medium text-sm transition-all"
          >
            {saving ? 'Adding...' : `Add "${displayName || '...'}" to Buy Queue`}
          </button>
        </div>
      </div>
    </div>
  );
}
