'use client';

import { useState } from 'react';
import {
  ExternalLink, Check, Trash2, ChevronDown, ChevronUp, GripVertical,
  Calendar, Zap, TrendingDown, TrendingUp, Minus,
  HelpCircle, Tag, RefreshCw
} from 'lucide-react';
import { PurchaseQueueEntry, PurchaseIntent } from '../lib/types';
import { Game } from '../lib/types';
import { localPurchaseDate, purchaseMatches } from '../lib/purchase';
import { cardOffer } from '../lib/card-purchase';
import { BuyPlanFields } from './BuyPlanFields';
import { planDraft, planUpdate, offerTiming } from '../lib/buy-plan';
import { differenceInCalendarDays } from 'date-fns';
import { parseReleaseDate } from '../lib/release-date';
import { getStoreUrl } from '../lib/calculations';
import { fetchCheapestPrice } from '../lib/price-fetch';
import { formatReleaseDate, getReleaseCountdown } from '../lib/release-date';
import { PriceSparkline } from './PriceSparkline';
import clsx from 'clsx';

interface Props {
  entry: PurchaseQueueEntry;
  allGames: Game[];
  onUpdate: (id: string, updates: Partial<PurchaseQueueEntry>) => Promise<void>;
  onMarkPurchased: (id: string, price?: number, gameId?: string) => Promise<void>;
  onDelete: (id: string) => void;
  playDate?: string;
  verdict?: string;
  /** Running budget remaining after this card; `ghost` projects a maybe without counting it. */
  budgetLeft?: { remaining: number | null; isOver: boolean; ghost?: boolean } | null;
  dragHandleProps?: React.HTMLAttributes<HTMLButtonElement>;
}

function getPriceStatus({ current, target }: ReturnType<typeof cardOffer>): { label: string; color: string; dot: string; glow: boolean } | null {
  if (current == null || target == null) return null;
  const ratio = current / target;
  if (current <= target) return { label: 'At target!', color: 'text-emerald-400', dot: 'bg-emerald-400', glow: true };
  if (ratio <= 1.2) return { label: 'Almost there', color: 'text-yellow-400', dot: 'bg-yellow-400', glow: false };
  return { label: 'Above target', color: 'text-red-400/60', dot: 'bg-red-400', glow: false };
}

function getSavings(entry: PurchaseQueueEntry): string | null {
  if (!entry.msrpEstimate || entry.currentPrice == null) return null;
  const saved = entry.msrpEstimate - entry.currentPrice;
  if (saved <= 0) return null;
  const pct = Math.round((saved / entry.msrpEstimate) * 100);
  return `${pct}% off`;
}

export function BuyQueueCard({ entry, allGames, onUpdate, onMarkPurchased, onDelete, playDate, budgetLeft, dragHandleProps }: Props) {
  const intent: PurchaseIntent = entry.intent ?? (entry.isMaybe ? 'maybe' : 'committed');
  const isMaybe = intent === 'maybe';
  const isDeferred = intent === 'deferred';
  const [plan, setPlan] = useState(() => planDraft(entry));
  const [msrp, setMsrp] = useState(String(entry.msrpEstimate ?? ''));
  const [savingPlan, setSavingPlan] = useState(false);
  const [planError, setPlanError] = useState(false);
  const changes = planUpdate(plan, Number(msrp), entry.targetPrice);
  const [expanded, setExpanded] = useState(false);
  const [editingCurrentPrice, setEditingCurrentPrice] = useState(false);
  const [editingTargetPrice, setEditingTargetPrice] = useState(false);
  const [editingReleaseDate, setEditingReleaseDate] = useState(false);
  const [priceInput, setPriceInput] = useState('');
  const [releaseDateInput, setReleaseDateInput] = useState('');
  const [showPurchaseConfirm, setShowPurchaseConfirm] = useState(false);
  const [purchaseState, setPurchaseState] = useState<'idle' | 'saving' | 'failed'>('idle');
  const [purchasePriceInput, setPurchasePriceInput] = useState('');
  const [fetchingPrice, setFetchingPrice] = useState(false);
  const [fetchMsg, setFetchMsg] = useState<string | null>(null);

  const [selectedId, setSelectedId] = useState('');
  const matches = purchaseMatches(entry, allGames);
  const matchedGame = matches.length === 1 ? matches[0] : matches.find(game => game.id === selectedId);
  const savedGame = matchedGame?.status === 'Wishlist' ? undefined : matchedGame;
  const days = getReleaseCountdown(entry.releaseDate);
  const upcoming = !!days;
  const offer = cardOffer(entry, localPurchaseDate());
  const priceStatus = getPriceStatus(offer);
  const savings = offer.current == null ? null : getSavings(entry);
  const isAtTarget = priceStatus?.glow ?? false;

  const storeLinks = getStoreUrl(entry.gameName, entry.platform);

  const handlePriceBlur = async (field: 'currentPrice' | 'targetPrice') => {
    const val = parseFloat(priceInput);
    if (!isNaN(val) && val >= 0) {
      if (field === 'currentPrice') {
        const today = localPurchaseDate();
        const history = entry.priceHistory ? [...entry.priceHistory] : [];
        const last = history[history.length - 1];
        if (last && last.date === today) {
          history[history.length - 1] = { date: today, price: val };
        } else {
          history.push({ date: today, price: val });
        }
        await onUpdate(entry.id, { currentPrice: val, priceHistory: history });
      } else {
        await onUpdate(entry.id, { targetPrice: val, targetDiscountPercent: null });
        setPlan(prev => ({ ...prev, percent: '' }));
      }
    }
    setEditingCurrentPrice(false);
    setEditingTargetPrice(false);
    setPriceInput('');
  };

  // Manual price history
  const priceHistory = entry.priceHistory ?? [];
  const lowestSeen = priceHistory.length > 0 ? Math.min(...priceHistory.map(p => p.price)) : null;
  const firstSeen = priceHistory.length > 0 ? priceHistory[0].price : null;
  const priceTrend =
    entry.currentPrice != null && firstSeen != null
      ? entry.currentPrice < firstSeen ? 'down' : entry.currentPrice > firstSeen ? 'up' : 'flat'
      : null;
  const atLowest = lowestSeen != null && offer.current != null && offer.current <= lowestSeen;

  // Stale-price nudge
  const checked = parseReleaseDate(priceHistory.at(-1)?.date);
  const age = checked ? Math.max(0, differenceInCalendarDays(new Date(), checked)) : null;

  const handleFetchPrice = async () => {
    setFetchingPrice(true);
    setFetchMsg(null);
    try {
      const result = await fetchCheapestPrice(entry.gameName);
      if (result && (entry.platform !== 'PC' || result.title.trim().toLowerCase() !== entry.gameName.trim().toLowerCase())) {
        setFetchMsg(`PC reference · ${result.title} $${result.price} · price unchanged`);
      } else if (result) {
        const today = localPurchaseDate();
        const history = entry.priceHistory ? [...entry.priceHistory] : [];
        const last = history[history.length - 1];
        if (last && last.date === today) history[history.length - 1] = { date: today, price: result.price };
        else history.push({ date: today, price: result.price });
        await onUpdate(entry.id, { currentPrice: result.price, priceHistory: history });
        setFetchMsg(`${result.source}: $${result.price}`);
      } else {
        setFetchMsg('No price found — enter manually');
      }
    } catch {
      setFetchMsg('Lookup failed — enter manually');
    } finally {
      setFetchingPrice(false);
      setTimeout(() => setFetchMsg(null), 4000);
    }
  };

  const handleReleaseDateBlur = async () => {
    if (releaseDateInput !== (entry.releaseDate ?? '')) {
      await onUpdate(entry.id, {
        releaseDate: releaseDateInput,
        releaseDateOverride: !!releaseDateInput && releaseDateInput !== matchedGame?.releaseDate,
      });
    }
    setEditingReleaseDate(false);
    setReleaseDateInput('');
  };

  const handleMarkPurchased = async () => {
    if (purchaseState === 'saving') return;
    setPurchaseState('saving');
    try {
      await onMarkPurchased(entry.id, savedGame?.price ?? Number(purchasePriceInput), matchedGame?.id);
      setShowPurchaseConfirm(false);
      setPurchaseState('idle');
    } catch {
      setPurchaseState('failed');
    }
  };

  // Countdown urgency
  const getCountdownStyle = () => {
    if (!upcoming || days === null) return null;
    if (days <= 7) return { color: 'text-red-400', bg: 'bg-red-500/15', pulse: true };
    if (days <= 30) return { color: 'text-amber-400', bg: 'bg-amber-500/15', pulse: false };
    if (days <= 90) return { color: 'text-purple-400', bg: 'bg-purple-500/15', pulse: false };
    return { color: 'text-white/40', bg: 'bg-white/5', pulse: false };
  };
  const countdown = getCountdownStyle();

  // Day-1 / status badges (date-related identity only)
  const renderBadges = (variant: 'overlay' | 'inline') => (
    <>
      {entry.isDayOneBuy && (
        <span className={clsx('flex items-center gap-0.5 text-[9px] px-1 py-0.5 rounded flex-shrink-0',
          variant === 'overlay' ? 'bg-amber-500/25 text-amber-300' : 'bg-amber-500/15 text-amber-400')}>
          <Zap size={8} />Day 1
        </span>
      )}
      {isMaybe && (
        <span className={clsx('flex items-center gap-0.5 text-[9px] px-1 py-0.5 rounded flex-shrink-0',
          variant === 'overlay' ? 'bg-amber-500/20 text-amber-300' : 'bg-amber-500/15 text-amber-400')}>
          <HelpCircle size={8} />Maybe
        </span>
      )}
      {isDeferred && (
        <span className={clsx('flex items-center gap-0.5 text-[9px] px-1 py-0.5 rounded flex-shrink-0',
          variant === 'overlay' ? 'bg-blue-500/20 text-blue-300' : 'bg-blue-500/15 text-blue-400')}>
          <Tag size={8} />Deferred
        </span>
      )}
    </>
  );

  return (
    <div className="flex items-stretch gap-1.5">
      {dragHandleProps && (
        <button
          {...dragHandleProps}
          className="flex-shrink-0 flex items-center justify-center w-5 rounded-lg text-white/15 hover:text-white/50 hover:bg-white/5 cursor-grab active:cursor-grabbing transition-colors touch-none"
          aria-label="Drag to reorder"
        >
          <GripVertical size={13} />
        </button>
      )}
    <div className={clsx(
      'flex-1 min-w-0 rounded-lg overflow-hidden transition-all',
      isMaybe
        ? 'border border-dashed border-amber-500/25 opacity-90'
        : isDeferred
          ? 'border border-dashed border-blue-500/25 opacity-95'
          : isAtTarget
            ? 'border-2 border-emerald-500/40 buy-queue-price-glow'
            : 'border border-white/8 hover:border-white/12'
    )}>
      {/* Header — compact thumbnail or icon, name + date badges */}
      {entry.thumbnail ? (
        <div className="relative h-14 overflow-hidden">
          <img src={entry.thumbnail} alt={entry.gameName} className="w-full h-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#12121a] via-[#12121a]/60 to-transparent" />
          {upcoming && countdown && days !== null && (
            <div className={clsx(
              'absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded text-[10px] font-bold flex items-center gap-1',
              countdown.bg, countdown.color, countdown.pulse && 'buy-queue-countdown-pulse'
            )}>
              <Calendar size={10} />
              {days <= 0 ? 'Today!' : `${days}d`}
            </div>
          )}
          <div className="absolute bottom-1.5 left-2.5 right-2.5 flex items-center gap-1.5">
            <span className="text-sm font-semibold text-white truncate drop-shadow-lg">{entry.gameName}</span>
            {renderBadges('overlay')}
          </div>
        </div>
      ) : (
        <div className="px-2.5 pt-2 pb-1 flex items-center gap-2">
          <div className="w-7 h-7 rounded-md bg-gradient-to-br from-purple-500/20 to-emerald-500/20 flex items-center justify-center flex-shrink-0">
            <span className="text-sm">🎮</span>
          </div>
          <div className="flex items-center gap-1.5 flex-wrap min-w-0">
            <span className="text-sm font-medium text-white/90 truncate">{entry.gameName}</span>
            {renderBadges('inline')}
          </div>
        </div>
      )}

      {/* Compact body — dates + prices only */}
      <div className="bg-white/[0.03] px-2.5 pb-2 pt-1.5 space-y-1.5">
        {/* Date + price status */}
        <div className="flex items-center gap-2 text-[11px]">
          <Calendar size={10} className="text-white/20 flex-shrink-0" />
          {editingReleaseDate ? (
            <input
              autoFocus
              type="date"
              value={releaseDateInput}
              onChange={e => setReleaseDateInput(e.target.value)}
              onBlur={handleReleaseDateBlur}
              onKeyDown={e => { if (e.key === 'Enter') handleReleaseDateBlur(); if (e.key === 'Escape') setEditingReleaseDate(false); }}
              className="bg-white/10 text-white text-[11px] px-1.5 py-0.5 rounded focus:outline-none"
            />
          ) : (
            <button
              onClick={() => { setEditingReleaseDate(true); setReleaseDateInput(entry.releaseDate || ''); }}
              className="text-white/35 hover:text-white/60 transition-colors underline decoration-dotted"
            >
              {entry.releaseDate
                ? (upcoming ? `Coming ${formatReleaseDate(entry.releaseDate)}` : `Released ${formatReleaseDate(entry.releaseDate)}`)
                : 'Set date'}
            </button>
          )}
          <div className="ml-auto flex items-center gap-2 flex-shrink-0">
            {!upcoming && priceStatus && (
              <span className={clsx('flex items-center gap-1', priceStatus.color)}>
                <span className={clsx('w-1.5 h-1.5 rounded-full flex-shrink-0', priceStatus.dot)} />
                {priceStatus.label}
              </span>
            )}
            {budgetLeft && budgetLeft.remaining != null && (
              <span className={clsx('px-1.5 py-0.5 rounded text-[10px] font-medium',
                budgetLeft.ghost ? 'border border-dashed border-white/15 text-white/35'
                  : budgetLeft.isOver ? 'bg-red-500/15 text-red-400'
                    : 'bg-white/5 text-white/55')}>
                {budgetLeft.ghost
                  ? `would leave $${Math.round(budgetLeft.remaining)}`
                  : budgetLeft.isOver
                    ? `over $${Math.abs(Math.round(budgetLeft.remaining))}`
                    : `$${Math.round(budgetLeft.remaining)} left`}
              </span>
            )}
          </div>
        </div>

        {/* Price row */}
        <div className="flex items-center gap-2.5 flex-wrap text-[11px]">
          {entry.msrpEstimate && (
            <span className="text-white/25">MSRP <span className="text-white/40">${entry.msrpEstimate}</span></span>
          )}
          <div className="flex items-center gap-1">
            <span className="text-white/60">{offer.expired ? 'Last offer' : 'Recorded'}</span>
            {editingCurrentPrice ? (
              <input
                autoFocus
                type="number"
                value={priceInput}
                onChange={e => setPriceInput(e.target.value)}
                onBlur={() => handlePriceBlur('currentPrice')}
                onKeyDown={e => { if (e.key === 'Enter') handlePriceBlur('currentPrice'); if (e.key === 'Escape') setEditingCurrentPrice(false); }}
                className="w-14 bg-white/10 text-white text-xs px-1.5 py-0.5 rounded focus:outline-none"
                placeholder="$0"
                min="0"
              />
            ) : (
              <button
                onClick={() => { setEditingCurrentPrice(true); setPriceInput(entry.currentPrice?.toString() || ''); }}
                className="text-white/50 hover:text-white/80 transition-colors underline decoration-dotted"
              >
                {entry.currentPrice != null ? `$${entry.currentPrice}` : 'set'}
              </button>
            )}
            <button
              onClick={handleFetchPrice}
              disabled={fetchingPrice}
              title="Look up current PC price (CheapShark)"
              className="p-1 text-white/60 hover:text-emerald-400 transition-colors"
            >
              <RefreshCw size={10} className={clsx(fetchingPrice && 'animate-spin')} />
            </button>
          </div>
          <div className="flex items-center gap-1">
            <span className="text-white/30">Buy at</span>
            {editingTargetPrice ? (
              <input
                autoFocus
                type="number"
                value={priceInput}
                onChange={e => setPriceInput(e.target.value)}
                onBlur={() => handlePriceBlur('targetPrice')}
                onKeyDown={e => { if (e.key === 'Enter') handlePriceBlur('targetPrice'); if (e.key === 'Escape') setEditingTargetPrice(false); }}
                className="w-14 bg-white/10 text-white text-xs px-1.5 py-0.5 rounded focus:outline-none"
                placeholder="$0"
                min="0"
              />
            ) : (
              <button
                onClick={() => { setEditingTargetPrice(true); setPriceInput(entry.targetPrice?.toString() || ''); }}
                className="text-white/50 hover:text-white/80 transition-colors underline decoration-dotted"
              >
                {entry.targetPrice != null ? `$${entry.targetPrice}` : 'set'}
              </button>
            )}
          </div>
          {savings && (
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-400">{savings}</span>
          )}
        </div>

        <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-white/65">
          {entry.currentPrice != null && <span className={age == null || age >= 21 ? 'text-amber-300' : ''}>
            {age == null ? 'Price age unknown' : age ? `Checked ${age}d ago` : 'Checked today'}
          </span>}
          {entry.targetDiscountPercent != null && <span>Target {entry.targetDiscountPercent}% off</span>}
          {entry.buyByDate && <span className="text-amber-200">Buy by {formatReleaseDate(entry.buyByDate)}</span>}
          {playDate && <span>Estimated play {formatReleaseDate(playDate)}</span>}
          {entry.offerEndsOn && <span className="text-sky-200">{offer.expired ? 'Expired' : 'Offer ends'} {formatReleaseDate(entry.offerEndsOn)} · {offer.expired ? 'Check price again' : offerTiming(entry.offerEndsOn, playDate)}</span>}
        </div>
        {fetchMsg && <div className="text-[10px] text-white/40">{fetchMsg}</div>}

        {/* Price history sparkline */}
        {lowestSeen != null && priceHistory.length >= 2 && (
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[10px] text-white/30 min-w-0">
              {priceTrend === 'down' ? <TrendingDown size={9} className="text-emerald-400/60" /> :
               priceTrend === 'up' ? <TrendingUp size={9} className="text-red-400/50" /> :
               <Minus size={9} className="text-white/20" />}
              <span>Low <span className={clsx('font-medium', atLowest ? 'text-emerald-400' : 'text-white/50')}>${lowestSeen}</span></span>
              {atLowest && <span className="text-[9px] px-1 py-0.5 rounded bg-emerald-500/15 text-emerald-400">best</span>}
            </div>
            <PriceSparkline history={priceHistory} target={entry.targetPrice} />
          </div>
        )}

        {/* Expand toggle — actions only */}
        <button
          onClick={() => { setPlan(planDraft(entry)); setExpanded(!expanded); }}
          className="w-full flex items-center justify-center gap-1 pt-1.5 border-t border-white/5 text-white/20 hover:text-white/40 transition-colors text-[11px]"
        >
          {expanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
          {expanded ? 'Less' : 'Edit plan & purchase'}
        </button>
      </div>

      {/* Expanded section — actions only */}
      {expanded && (
        <div className="px-2.5 pb-2.5 bg-white/[0.03] flex items-center gap-2 flex-wrap">
          {storeLinks.map((store, i) => (
            <a
              key={i}
              href={store.url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-500/10 text-blue-400 hover:bg-blue-500/20 text-xs transition-all"
            >
              <ExternalLink size={12} />
              {store.label}
            </a>
          ))}

          {!showPurchaseConfirm ? (
            <button
              onClick={() => { setShowPurchaseConfirm(true); setPurchaseState('idle'); setPurchasePriceInput((offer.current ?? (offer.expired ? undefined : offer.target))?.toString() ?? ''); }}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20 text-xs transition-all"
            >
              <Check size={12} />
              {savedGame ? 'Link purchase' : 'Bought It'}
            </button>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              {matches.length > 1 && (
                <select
                  aria-label="Choose matching library game"
                  className="rounded bg-slate-900 p-1 text-xs text-white"
                  value={selectedId}
                  onChange={event => setSelectedId(event.target.value)}
                  disabled={purchaseState === 'saving'}
                >
                  <option value="">Select library game…</option>
                  {matches.map(game => (
                    <option key={game.id} value={game.id}>
                      {game.name} · {game.platform ?? 'No platform'} · {game.status} · {game.id.slice(-6)}
                    </option>
                  ))}
                </select>
              )}
              {savedGame ? (
                <span className="text-xs text-white/60">In library · ${savedGame.price.toFixed(2)}</span>
              ) : (
                <div className="relative">
                  <span className="absolute left-2 top-1/2 -translate-y-1/2 text-white/30 text-xs">$</span>
                  <input
                    type="number"
                    autoFocus
                    aria-label="Price paid"
                    min={0}
                    step="0.01"
                    disabled={purchaseState === 'saving'}
                    value={purchasePriceInput}
                    onChange={e => setPurchasePriceInput(e.target.value)}
                    placeholder="paid"
                    className="w-20 bg-white/5 border border-white/10 rounded-lg pl-5 pr-2 py-1 text-xs text-white focus:outline-none focus:border-emerald-500/40"
                  />
                </div>
              )}
              <button
                disabled={purchaseState === 'saving' || (matches.length > 1 && !matchedGame) || (!savedGame && (!purchasePriceInput || Number(purchasePriceInput) < 0))}
                onClick={handleMarkPurchased}
                className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs hover:bg-emerald-500 transition-all disabled:opacity-50"
              >
                {purchaseState === 'saving' ? 'Saving…' : purchaseState === 'failed' ? 'Retry' : 'Confirm'}
              </button>
              {purchaseState === 'failed' && (
                <span role="alert" className="text-xs text-red-300">Couldn’t finish saving this purchase.</span>
              )}
              <button
                disabled={purchaseState === 'saving'}
                onClick={() => setShowPurchaseConfirm(false)}
                className="text-white/30 hover:text-white/60 text-xs transition-colors"
              >
                ×
              </button>
            </div>
          )}

          <div className="w-full space-y-2 rounded-lg bg-black/15 p-2">
            <label className="flex items-center gap-2 text-xs text-white/65">MSRP $
              <input type="number" min="0" value={msrp} onChange={e => setMsrp(e.target.value)}
                className="w-24 rounded-lg bg-white/10 p-2" />
            </label>
            <BuyPlanFields plan={plan} change={setPlan} msrp={Number(msrp)} target={entry.targetPrice} />
            <button disabled={!changes || savingPlan || Number(msrp) < 0}
              className="rounded-lg bg-emerald-600 px-3 py-2 text-xs text-white disabled:opacity-40"
              onClick={async () => {
                if (!changes) return;
                setSavingPlan(true);
                try {
                  await onUpdate(entry.id, { ...changes, msrpEstimate: msrp ? Number(msrp) : entry.msrpEstimate });
                  setExpanded(false);
                  setPlanError(false);
                } catch { setPlanError(true); }
                finally { setSavingPlan(false); }
              }}>{savingPlan ? 'Saving…' : 'Save plan'}</button>
            {planError && <span role="alert" className="text-xs text-red-300"> Couldn’t save. Try again.</span>}
          </div>

          <button
            onClick={() => onDelete(entry.id)}
            className="ml-auto flex items-center gap-1 px-2 py-1.5 rounded-lg text-red-400/50 hover:text-red-400 hover:bg-red-500/10 text-xs transition-all"
          >
            <Trash2 size={12} />
          </button>
        </div>
      )}
    </div>
    </div>
  );
}
