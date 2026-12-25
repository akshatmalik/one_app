'use client';

import { Compass, Home, History, Library, ListOrdered } from 'lucide-react';
import clsx from 'clsx';

// Keep the original view IDs so existing bookmarks in local storage, alerts and
// command-palette shortcuts all resolve to the same destination.
const destinations = [
  { label: 'Today', icon: Home, views: [{ id: 'today', label: 'Today' }] },
  { label: 'Library', icon: Library, views: [{ id: 'games', label: 'Library' }] },
  { label: 'Plan', icon: ListOrdered, views: [
    { id: 'up-next', label: 'Up Next' },
    { id: 'estimator', label: 'Finish dates' },
    { id: 'buy-queue', label: 'Buy Queue' },
  ] },
  { label: 'Discover', icon: Compass, views: [
    { id: 'discover', label: 'Picks & PS Plus' },
    { id: 'release-radar', label: 'Release Radar' },
  ] },
  { label: 'History', icon: History, views: [
    { id: 'timeline', label: 'Timeline' },
    { id: 'stats', label: 'Stats' },
    { id: 'leaderboard', label: 'Ranks' },
  ] },
] as const;

export type GamingView = typeof destinations[number]['views'][number]['id'];

const views = destinations.flatMap(({ views }) => [...views]);

export function viewLabel(view: GamingView) {
  return views.find(v => v.id === view)!.label;
}

export function initialView(): GamingView {
  if (typeof window === 'undefined') return 'today';
  const saved = localStorage.getItem('ga-last-tab');
  return views.find(v => v.id === saved)?.id ?? 'today';
}

interface Props {
  view: GamingView;
  onSelect: (view: GamingView) => void;
  hasNewDrop: boolean;
}

export function GamingNavigation({ view, onSelect, hasNewDrop }: Props) {
  const selected = destinations.find(d => d.views.some(v => v.id === view))!;

  return (
    <nav aria-label="Gaming" className="space-y-3">
      <div className="grid grid-cols-5 gap-1 rounded-2xl border border-white/10 bg-white/[0.025] p-1">
        {destinations.map(destination => {
          const { icon: Icon, label } = destination;
          const active = destination === selected;
          return (
            <button
              key={label}
              aria-current={active ? 'page' : undefined}
              onClick={() => onSelect(destination.views[0].id)}
              className={clsx(
                'flex min-w-0 flex-col items-center justify-center gap-1 rounded-xl py-2.5 text-[11px] font-medium transition-colors sm:flex-row sm:gap-2 sm:text-sm',
                active ? 'bg-violet-500/20 text-violet-200 ring-1 ring-inset ring-violet-400/25' : 'text-white/60 hover:bg-white/5 hover:text-white',
              )}
            >
              <span className="relative">
                <Icon size={17} />
                {label === 'Discover' && hasNewDrop && (
                  <span className="absolute -right-1 -top-0.5 h-2 w-2 rounded-full bg-cyan-300" aria-label="New PS Plus games" />
                )}
              </span>
              {label}
            </button>
          );
        })}
      </div>
      {selected.views.length > 1 && (
        <div className="flex gap-1" role="group" aria-label={selected.label + ' views'}>
          {selected.views.map(tab => (
            <button
              key={tab.id}
              aria-pressed={view === tab.id}
              onClick={() => onSelect(tab.id)}
              className={clsx(
                'min-h-10 flex-1 rounded-lg px-2 py-2 text-xs font-medium transition-colors sm:flex-none sm:px-5 sm:text-sm',
                view === tab.id ? 'bg-white/10 text-white' : 'text-white/55 hover:bg-white/5 hover:text-white',
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>
      )}
    </nav>
  );
}
