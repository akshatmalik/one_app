'use client';

import { useRef } from 'react';
import { ShareButton } from './ShareButton';
import type { CardRank } from '../lib/card-rank';
import { ArrowUpRight, RotateCcw, Trophy } from 'lucide-react';
import type { GameWithMetrics } from '../hooks/useAnalytics';
import type { Game, PurchaseQueueEntry } from '../lib/types';
import { cardHistory, cardPrices } from '../lib/card-history';
import { getLibraryRank, getRatingRank, toDateKey } from '../lib/calculations';
import { formatReleaseDate } from '../lib/release-date';
import { formatSessionDuration as duration } from '../lib/session-duration';

interface Props {
  game: GameWithMetrics;
  allGames: Game[];
  onFlip: () => void;
  onOpen?: () => void;
  purchase?: PurchaseQueueEntry;
  rank?: CardRank;
  tier?: string;
}

const money = (amount: number) => '$' + amount.toFixed(2);
const caption = 'text-[11px] font-medium tracking-wide text-indigo-200';

function WishlistHistory({ game, purchase, today }: { game: Game; purchase?: PurchaseQueueEntry; today: string }) {
  const { expired, price, history } = cardPrices(purchase, today);
  const release = purchase?.releaseDate ?? game.releaseDate;
  return (
    <>
      <dl className="space-y-2 rounded-lg bg-indigo-400/10 p-2 [&_dt]:text-indigo-200">
        <div><dt>Release</dt><dd>{release ? formatReleaseDate(release) : game.releaseDateStatus === 'released' ? 'Released' : game.releaseDateStatus === 'delayed' ? 'Delayed' : 'Date TBA'}</dd></div>
        <div><dt>Recorded price</dt><dd>{expired ? 'Offer expired' : price != null ? money(price) : game.price > 0 ? money(game.price) : 'Unknown'}</dd></div>
        {purchase?.offerEndsOn && !expired && <div><dt>Offer ends</dt><dd>{formatReleaseDate(purchase.offerEndsOn)}</dd></div>}
        {purchase?.targetPrice != null ? <div><dt>Target</dt><dd>{money(purchase.targetPrice)}</dd></div>
          : !!purchase?.targetDiscountPercent && <div><dt>Target</dt><dd>{purchase.targetDiscountPercent}% off</dd></div>}
        {!!game.expectedHours && <div><dt>Est. length</dt><dd>{duration(game.expectedHours)}</dd></div>}
      </dl>
      {history.length > 0 && <div>
        <h4 className={caption}>Price history</h4>
        {history.map(({ date, price }, i) => <p key={i} className="flex flex-wrap justify-between gap-x-2 pt-1">
          <time dateTime={date}>{formatReleaseDate(date)}</time><span>{money(price)}</span>
        </p>)}
      </div>}
    </>
  );
}

function PlayHistory({ game, allGames, today }: Pick<Props, 'game' | 'allGames'> & { today: string }) {
  const { events, sessions, average } = cardHistory(game, today);
  const recent = sessions.slice(-20);
  const peak = Math.max(...recent.map(log => log.hours), 0);
  const rank = game.totalHours > 0 ? getLibraryRank(game, allGames, 'hours') : null;
  const rating = getRatingRank(game, allGames);
  const remaining = (game.expectedHours ?? 0) - game.totalHours;
  const active = game.status !== 'Completed' && game.status !== 'Abandoned';
  return (
    <>
      <div className="space-y-1 rounded-lg bg-indigo-400/10 p-2">
        <p className="text-sm font-semibold text-white">{duration(game.totalHours)} played</p>
        {rank && rank.rank > 0 && <p>#{rank.rank} by playtime</p>}
        {rating.rank > 0 && <p>#{rating.rank} of {rating.total} rated</p>}
        {active && remaining > 0 && <p className="text-cyan-200">~{duration(remaining)} left{average > 0 && ' · ~' + Math.ceil(remaining / average) + ' sessions'}</p>}
        {active && game.playNotBefore && game.playNotBefore > today && <p>Play from {formatReleaseDate(game.playNotBefore)}</p>}
        {active && game.queuePosition != null && <p>Up Next · #{game.queuePosition}</p>}
        {game.subscriptionSource && <p>{game.subscriptionSource}</p>}
      </div>
      {events.length > 0 && <ol className="ml-1 border-l border-indigo-300/30">
        {events.map(({ label, date }) => (
          <li key={label} className="relative flex flex-wrap justify-between gap-x-2 pl-3 pb-2 last:pb-0">
            <span aria-hidden className="absolute -left-1 top-1 size-2 rounded-full bg-indigo-300" />
            <span className="font-medium text-white">{label}</span>
            <time dateTime={date} className="text-white/70">{formatReleaseDate(date)}</time>
          </li>
        ))}
      </ol>}
      {recent.length > 0 && <div>
        <p className={caption}>{sessions.length} logged {sessions.length === 1 ? 'session' : 'sessions'}</p>
        <div className="my-1 flex h-8 items-end gap-0.5" role="img" aria-label={`Last ${recent.length} session durations, longest ${duration(peak)}`}>
          {recent.map(log => <span key={log.id} title={formatReleaseDate(log.date) + ' · ' + duration(log.hours)}
            className="max-w-3 flex-1 rounded-t-sm bg-gradient-to-t from-indigo-500 to-cyan-300"
            style={{ height: Math.max(6, 100 * log.hours / peak) + '%' }} />)}
        </div>
        <p>{duration(average)} average</p>
      </div>}
      {!!game.awards?.length && <div className="space-y-1 border-t border-white/10 pt-2">
        <h4 className="flex items-center gap-1 font-semibold text-amber-200"><Trophy size={14} /> Awards · {game.awards.length}</h4>
        {game.awards.map(award => <p key={award.id}>{award.categoryLabel} <span className="text-white/65">· {award.periodLabel}</span></p>)}
      </div>}
    </>
  );
}

export function CardHistory({ game, allGames, onFlip, onOpen, purchase, rank, tier }: Props) {
  const keepsake = useRef<HTMLDivElement>(null);
  const today = toDateKey(new Date());
  const wishlist = game.status === 'Wishlist';
  return (
    <>
      <div className="mb-2 flex shrink-0 items-center justify-between gap-1 border-b border-white/10 pb-1">
        <div className="min-w-0">
          <p className={caption}>{wishlist ? 'Watchlist' : game.status === 'Completed' ? 'Your legacy' : 'Your journey'}</p>
          <h3 className="truncate text-sm font-bold text-white">{game.name}</h3>
        </div>
        <button type="button" onClick={onFlip} aria-label={`Flip ${game.name} to front`}
          className="grid size-11 shrink-0 place-items-center rounded-xl bg-white/10 text-white hover:bg-white/15">
          <RotateCcw size={17} />
        </button>
      </div>
      <div tabIndex={0} role="region" aria-label={game.name + ' history'}
        className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain break-words text-xs leading-relaxed text-white/85 tabular-nums">
        {wishlist ? <WishlistHistory game={game} purchase={purchase} today={today} />
          : <PlayHistory game={game} allGames={allGames} today={today} />}
        {!wishlist && <>
          <div ref={keepsake} className="space-y-2 rounded-xl border border-indigo-300/25 bg-gradient-to-br from-[#272653] to-[#0c1323] p-4">
            <p className="text-[10px] font-semibold uppercase tracking-widest text-indigo-200">OneApp · My collection</p>
            <p className="text-lg font-bold text-white">{game.name}</p>
            <p>{duration(game.totalHours)} played{game.rating > 0 && ' · ' + game.rating + '/10'}{tier && ' · Tier ' + tier}</p>
            {rank && <p className="text-cyan-200">Elo #{rank.place}
              {rank.genrePlace && ' · #' + rank.genrePlace + ' in ' + game.genre}
              {rank.yearPlace && ' · #' + rank.yearPlace + ' among ' + game.endDate?.slice(0,4) + ' finishes'}</p>}
            {!!game.awards?.length && <p className="text-amber-200">{game.awards.length} awards · {game.awards[0].categoryLabel}</p>}
          </div>
          <ShareButton targetRef={keepsake} filename="oneapp-collection" className="flex-wrap [&_button]:min-h-11" />
        </>}
        {onOpen && <button type="button" onClick={onOpen} className="flex min-h-11 w-full items-center justify-center gap-1 rounded-lg bg-cyan-300/10 font-medium text-cyan-100">
          Details <ArrowUpRight size={14} />
        </button>}
      </div>
    </>
  );
}
