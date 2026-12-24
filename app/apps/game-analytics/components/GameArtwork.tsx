'use client';

import { useState, type ReactNode } from 'react';
import { Gamepad2 } from 'lucide-react';

interface ArtworkProps {
  src?: string;
  className?: string;
  poster?: boolean;
}

/** Decorative cover beside a visible game name. Keep the same footprint if the image fails. */
export function GameArtwork({ src, className = 'size-full', poster }: ArtworkProps) {
  const [failed, setFailed] = useState<string>();
  return <span aria-hidden className={`relative grid shrink-0 place-items-center overflow-hidden bg-indigo-400/10 ${className}`}>
    {src && src !== failed
      ? <img src={src} alt="" loading="lazy" decoding="async" draggable={false} onError={() => setFailed(src)}
          className={`absolute inset-0 size-full object-cover ${poster ? 'object-[50%_35%]' : 'object-center'}`} />
      : <Gamepad2 size={24} className="text-indigo-200/60" />}
    {poster && <span className="absolute inset-0 bg-gradient-to-t from-[#11131f] via-[#11131f]/55 to-black/10" />}
  </span>;
}

export function MiniGame({ game, children, onOpen, large }: {
  game: { name: string; thumbnail?: string };
  children: ReactNode;
  onOpen: () => void;
  large?: boolean;
}) {
  return <button type="button" onClick={onOpen} aria-label={`Open ${game.name}`}
    className="group flex w-full min-w-0 items-center gap-3 rounded-xl text-left focus-visible:ring-2 focus-visible:ring-indigo-300">
    <GameArtwork src={game.thumbnail} className={large ? 'size-16 rounded-xl' : 'size-12 rounded-lg'} />
    <span className="min-w-0 flex-1">
      <span className={`block truncate font-semibold text-white group-hover:text-indigo-200 ${large ? 'text-base' : 'text-sm'}`}>{game.name}</span>
      {children}
    </span>
  </button>;
}
