'use client';

import { useState, useEffect, useCallback, useRef } from 'react';

const STORAGE_KEY = 'ga-live-session-v1';

export interface LiveSessionTarget {
  gameId: string;
  gameName: string;
  thumbnail?: string;
}

interface StoredLiveSession extends LiveSessionTarget {
  /** When the current unpaused stretch began (resets on resume). Used to compute live elapsed time. */
  startedAt: number;
  /** When the session was first started — never mutated by pause/resume. Used to date the logged PlayLog. */
  firstStartedAt: number;
  /** Milliseconds accumulated from all completed (paused) stretches before the current one. */
  accumulatedMs: number;
  isPaused: boolean;
}

function readStored(key: string): StoredLiveSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as StoredLiveSession) : null;
  } catch {
    return null;
  }
}

function writeStored(key: string, session: StoredLiveSession | null) {
  if (typeof window === 'undefined') return;
  try {
    if (session) localStorage.setItem(key, JSON.stringify(session));
    else localStorage.removeItem(key);
    return true;
  } catch {
    // A blocked or full storage area must not prevent in-memory pause or stop.
  }
}

export interface LiveSessionStopResult {
  elapsedMs: number;
  firstStartedAt: number;
}

/**
 * Tracks a single global active play-session timer, persisted to localStorage so it
 * survives tab switches and page reloads. Only one game can be timed at a time.
 */
export function useLiveSession(userId: string | null, games: { id: string }[]) {
  const key = `${STORAGE_KEY}-${userId ?? 'local-user'}`;
  const [session, setSession] = useState<StoredLiveSession | null>(() => readStored(key));
  useEffect(() => {
    // Migrate the former global timer only if this account owns the timed game.
    if (session || !games.length) return;
    const legacy = readStored(STORAGE_KEY);
    if (legacy && games.some(game => game.id === legacy.gameId)) {
      if (writeStored(key, legacy)) writeStored(STORAGE_KEY, null);
      setSession(legacy);
    }
  }, [key, games, session]);
  const [now, setNow] = useState(() => Date.now());
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (session && !session.isPaused) {
      tickRef.current = setInterval(() => setNow(Date.now()), 1000);
    }
    return () => {
      if (tickRef.current) clearInterval(tickRef.current);
    };
  }, [session]);

  const elapsedMs = session
    ? session.accumulatedMs + (session.isPaused ? 0 : Math.max(0, now - session.startedAt))
    : 0;

  const start = useCallback((target: LiveSessionTarget) => {
    const ts = Date.now();
    const next: StoredLiveSession = {
      ...target,
      startedAt: ts,
      firstStartedAt: ts,
      accumulatedMs: 0,
      isPaused: false,
    };
    writeStored(key, next);
    setSession(next);
    setNow(ts);
  }, [key]);

  const pause = useCallback(() => {
    setSession((prev) => {
      if (!prev || prev.isPaused) return prev;
      const next: StoredLiveSession = {
        ...prev,
        accumulatedMs: prev.accumulatedMs + Math.max(0, Date.now() - prev.startedAt),
        isPaused: true,
      };
      writeStored(key, next);
      return next;
    });
  }, [key]);

  const resume = useCallback(() => {
    setSession((prev) => {
      if (!prev || !prev.isPaused) return prev;
      const next: StoredLiveSession = { ...prev, startedAt: Date.now(), isPaused: false };
      writeStored(key, next);
      return next;
    });
  }, [key]);

  const stop = useCallback((): LiveSessionStopResult | null => {
    const prev = session;
    if (!prev) return null;
    const finalElapsedMs = prev.accumulatedMs + (prev.isPaused ? 0 : Math.max(0, Date.now() - prev.startedAt));
    writeStored(key, null);
    setSession(null);
    return { elapsedMs: finalElapsedMs, firstStartedAt: prev.firstStartedAt };
  }, [session, key]);

  const discard = useCallback(() => {
    writeStored(key, null);
    setSession(null);
  }, [key]);

  return {
    activeSession: session,
    isPaused: session?.isPaused ?? false,
    elapsedMs,
    start,
    pause,
    resume,
    stop,
    discard,
  };
}
