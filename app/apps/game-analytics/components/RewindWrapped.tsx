'use client';
import { useRef, useState } from 'react';
import type { Draft, Slide } from '../lib/rewind';
import { ShareButton } from './ShareButton';

export function RewindWrapped({ year, draft, patch, slides, archived }: {
  year: number; draft: Draft; patch: (p: Partial<Draft>) => void; slides: Slide[]; archived: boolean;
}) {
  const [index, setIndex] = useState(0);
  const poster = useRef<HTMLDivElement>(null);
  const current = Math.min(index, slides.length - 1);
  const slide = slides[current];
  return <div className="space-y-4 max-w-sm mx-auto">
    <div className="flex items-center justify-between">
      <button className="rw-chip" onClick={() => setIndex((current + slides.length - 1) % slides.length)}>← Prev</button>
      <span className="text-sm">{current+1} / {slides.length}</span>
      <button className="rw-chip" onClick={() => setIndex((current + 1) % slides.length)}>Next →</button>
    </div>
    <div className="rw-poster flex flex-col justify-between gap-6 aspect-[9/16]" ref={poster}>
      <div className="rw-caption">✦　{year}　/　{slide.label}</div>
      <div><h2>{slide.title}</h2><p className="text-white/65 mt-3">{slide.detail}</p></div>
      <div>{slide.rows.map((row,i) => <p key={i} className="border-t border-white/15 py-2 font-medium text-sm">{row}</p>)}</div>
      <div className="rw-caption">One App　·　Game Rewind</div>
    </div>
    <ShareButton targetRef={poster} filename={`game-rewind-${year}-${current+1}`} />
    {!archived && <>
      <input className="rw-field w-full" placeholder="Personalize the opening title" aria-label="Opening title" value={draft.caption} maxLength={54}
        onChange={e => { patch({ caption: e.target.value }); setIndex(0); }} />
      <button className="rw-chip w-full" onClick={() => {
        if (!draft.archive || window.confirm('Replace the saved Wrapped for ' + year + '?')) patch({ archive: slides });
      }}>{draft.archive ? 'Replace saved Wrapped' : 'Save Wrapped on this device'}</button>
      <p className="text-sm text-white/60">These cards include selected tags. Your private notes, letter and spending are excluded.</p>
    </>}
  </div>;
}
