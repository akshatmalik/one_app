'use client';

import { isValidElement, type ReactNode } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { recapChapter } from '../lib/recap-chapter';

interface RecapControlsProps {
  period: string;
  screens: ReactNode[];
  current: number;
  share: ReactNode;
  autoplay?: ReactNode;
  onJump: (index: number) => void;
  onClose: () => void;
  onPause?: () => void;
}

const control = 'inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1 rounded-xl bg-white/10 px-2 hover:bg-white/15 disabled:opacity-30';

export function RecapControls({ period, screens, current, share, autoplay, onJump, onClose, onPause }: RecapControlsProps) {
  const chapters = screens.map((screen, i) => recapChapter(isValidElement(screen) ? screen.key : null, i));
  const last = current === chapters.length - 1;
  return (
    <>
      <header className="absolute inset-x-0 top-0 z-40 bg-[#0a0a0f]/90 pt-[env(safe-area-inset-top)] font-sans text-white backdrop-blur-md">
        <div className="mx-auto flex max-w-3xl items-center gap-2 px-3 py-1">
          <div className="grid size-11 shrink-0 place-items-center [&>button]:min-h-11 [&>button]:min-w-11">{share}</div>
          <div className="min-w-0 flex-1 text-center" aria-live="polite" aria-atomic="true">
            <p className="truncate text-xs text-indigo-200">{period}</p>
            <p className="truncate text-sm font-semibold">{chapters[current]}</p>
          </div>
          <button className={control} onClick={onClose} aria-label="Close recap"><X size={20} /></button>
        </div>
        <div className="h-1 bg-white/10" aria-hidden>
          <div className="h-full bg-gradient-to-r from-indigo-400 to-cyan-300 motion-safe:transition-[width]"
            style={{ width: ((current + 1) / chapters.length * 100) + '%' }} />
        </div>
      </header>
      <nav aria-label="Recap chapters" className="absolute inset-x-0 bottom-0 z-40 bg-[#0a0a0f]/90 pb-[env(safe-area-inset-bottom)] font-sans text-sm text-white backdrop-blur-md">
        <div className="mx-auto flex max-w-md items-center justify-between gap-1 px-2 py-2">
          <button className={control} disabled={current === 0} onClick={() => onJump(current - 1)} aria-label="Previous chapter"><ChevronLeft size={20} /></button>
          <label className="relative flex min-h-11 flex-1 items-center justify-center gap-1 rounded-xl text-indigo-200 focus-within:ring-2 focus-within:ring-indigo-300">
            <span className={autoplay ? 'hidden sm:inline' : ''}>Chapter</span>
            {current + 1} / {chapters.length} <ChevronDown size={16} />
            <select className="absolute inset-0 w-full cursor-pointer text-base text-black opacity-0" aria-label="Jump to chapter"
              value={current} onFocus={onPause} onChange={event => { onJump(Number(event.target.value)); event.target.blur(); }}>
              {chapters.map((title, i) => <option key={i} value={i}>{i + 1} · {title}</option>)}
            </select>
          </label>
          {autoplay}
          <button className={control + ' text-cyan-200'} aria-label={last ? 'Finish recap' : 'Next chapter'}
            onClick={() => last ? onClose() : onJump(current + 1)}>{last ? 'Done' : <ChevronRight size={20} />}</button>
        </div>
      </nav>
    </>
  );
}
