'use client';

import { useState } from 'react';
import Image from 'next/image';
import { formatSessionDuration, sessionHours } from '../lib/session-duration';
import { Play, Pause, Square, X, Gamepad2, Check } from 'lucide-react';
import clsx from 'clsx';
import { SessionMood } from '../lib/types';
import { formatClock } from '../lib/format';

interface LiveSessionBarProps {
  gameName: string;
  thumbnail?: string;
  elapsedMs: number;
  isPaused: boolean;
  onPause: () => void;
  onResume: () => void;
  onStopAndLog: (hours: number, mood?: SessionMood, notes?: string) => Promise<void>;
  onDiscard: () => void;
}

const MOOD_OPTIONS: { value: SessionMood; label: string; name: string }[] = [
  { value: 'great', label: '🔥', name: 'Great' },
  { value: 'good', label: '👍', name: 'Good' },
  { value: 'meh', label: '😐', name: 'Meh' },
  { value: 'grind', label: '💪', name: 'Grind' },
];

export function LiveSessionBar({
  gameName,
  thumbnail,
  elapsedMs,
  isPaused,
  onPause,
  onResume,
  onStopAndLog,
  onDiscard,
}: LiveSessionBarProps) {
  const [expanded, setExpanded] = useState(false);
  const [mood, setMood] = useState<SessionMood | undefined>();
  const [notes, setNotes] = useState('');
  const [minutes, setMinutes] = useState<string>();
  const [seconds, setSeconds] = useState<string>();
  const [resumeOnCancel, setResumeOnCancel] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);

  // Use the final paused timestamp, including the fraction since the last timer tick.
  const elapsedSeconds = Math.max(1, Math.round(elapsedMs / 1000));
  const mins = minutes ?? String(Math.floor(elapsedSeconds / 60));
  const secs = seconds ?? String(elapsedSeconds % 60);
  const hours = sessionHours(Number(mins), Number(secs));

  const handleStop = () => {
    setResumeOnCancel(!isPaused);
    if (!isPaused) onPause();
    setMinutes(undefined);
    setSeconds(undefined);
    setError(false);
    setExpanded(true);
  };

  const handleConfirmStop = async () => {
    if (hours === null || saving) return;
    setError(false);
    setSaving(true);
    try {
      await onStopAndLog(hours, mood, notes.trim() || undefined);
    } catch {
      setError(true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed bottom-3 inset-x-3 sm:bottom-4 sm:inset-x-auto sm:right-4 sm:w-80 z-50">
      <div className="rounded-2xl border border-purple-500/30 bg-[#15121f]/95 backdrop-blur-md shadow-2xl shadow-purple-900/30 overflow-hidden transition-all duration-200">
        {!expanded ? (
          <div className="flex items-center gap-3 p-3">
            {thumbnail ? (
              <Image unoptimized width={40} height={40} src={thumbnail} alt="" className="w-10 h-10 rounded-lg object-cover flex-shrink-0" />
            ) : (
              <div className="w-10 h-10 rounded-lg bg-purple-500/20 flex items-center justify-center flex-shrink-0">
                <Gamepad2 size={18} className="text-purple-300" />
              </div>
            )}
            <div className="flex-1 min-w-0">
              <p className="text-[10px] uppercase tracking-wide text-purple-300/70 font-semibold flex items-center gap-1">
                <span className={clsx('w-1.5 h-1.5 rounded-full', isPaused ? 'bg-white/30' : 'bg-emerald-400 animate-pulse')} />
                {isPaused ? 'Paused' : 'Now Playing'}
              </p>
              <p className="text-sm font-bold text-white/90 truncate">{gameName}</p>
            </div>
            <p className="text-lg font-mono font-bold text-white/90 tabular-nums">{formatClock(elapsedMs)}</p>
            <div className="flex items-center gap-1.5 flex-shrink-0">
              <button
                onClick={isPaused ? onResume : onPause}
                className="p-2 rounded-lg bg-white/5 text-white/70 active:bg-white/10 transition-colors"
                title={isPaused ? 'Resume' : 'Pause'}
              >
                {isPaused ? <Play size={16} /> : <Pause size={16} />}
              </button>
              <button
                onClick={handleStop}
                className="p-2 rounded-lg bg-purple-500/20 text-purple-300 active:bg-purple-500/30 transition-colors"
                title="Stop & log"
              >
                <Square size={16} />
              </button>
            </div>
          </div>
        ) : (
          <fieldset disabled={saving} className="p-4 max-h-[85dvh] overflow-y-auto">
            <div className="flex items-center justify-between mb-3">
              <p className="text-sm font-bold text-white/90">Stop & Log Session</p>
              <button
                aria-label="Back to timer"
                onClick={() => {
                  setExpanded(false);
                  if (resumeOnCancel) onResume();
                }}
                className="p-1 rounded-lg text-white/40 active:bg-white/10 transition-colors"
              >
                <X size={16} />
              </button>
            </div>
            <p className="text-xs text-white/40 mb-3 truncate">{gameName}</p>

            <div className="grid grid-cols-2 gap-2 mb-3 text-xs text-white/70">
              <label>
                Minutes
                <input type="number" inputMode="numeric" min={0} step={1} value={mins}
                  onChange={e => setMinutes(e.target.value)}
                  className="block w-full mt-1 p-2 rounded-lg bg-white/5 text-white" />
              </label>
              <label>
                Seconds
                <input type="number" inputMode="numeric" min={0} max={59} step={1} value={secs}
                  onChange={e => setSeconds(e.target.value)}
                  className="block w-full mt-1 p-2 rounded-lg bg-white/5 text-white" />
              </label>
            </div>
            {hours === null && <p role="alert" className="text-xs text-amber-300 mb-3">Enter a positive duration with 0–59 seconds.</p>}
            <label className="block mb-3 text-xs text-white/70">
              Resume note (optional)
              <textarea rows={2} value={notes} onChange={e => setNotes(e.target.value)}
                placeholder="Where should you pick up next time?"
                className="block w-full mt-1 p-2 rounded-lg bg-white/5 text-white placeholder:text-white/40" />
            </label>

            <div className="flex gap-2 mb-4">
              {MOOD_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  aria-pressed={mood === opt.value}
                  onClick={() => setMood(mood === opt.value ? undefined : opt.value)}
                  className={clsx(
                    'flex-1 flex flex-col items-center gap-0.5 py-2 rounded-lg text-xs transition-colors',
                    mood === opt.value
                      ? 'bg-purple-500/15 text-purple-400 border border-purple-500/20'
                      : 'bg-white/[0.02] text-white/30 border border-transparent'
                  )}
                >
                  <span className="text-base">{opt.label}</span>
                  <span className="text-[9px]">{opt.name}</span>
                </button>
              ))}
            </div>

            {error && (
              <p role="alert" className="text-xs text-amber-300 mb-3">
                Couldn’t save this session. The timer is paused and your edits are here. Try again.
              </p>
            )}
            <div className="flex items-center gap-2">
              <button
                disabled={hours === null || saving}
                onClick={handleConfirmStop}
                className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-bold bg-purple-600/30 text-purple-300 active:bg-purple-600/50 disabled:opacity-50 transition-colors"
              >
                <Check size={16} /> {saving ? 'Saving…' : hours === null ? 'Save' : `Save ${formatSessionDuration(hours)}`}
              </button>
              <button
                onClick={() => {
                  if (window.confirm('Discard this session and its notes?')) onDiscard();
                }}
                className="p-3 rounded-xl bg-white/5 text-white/30 active:bg-white/10 transition-colors"
                title="Discard session"
              >
                <X size={16} />
              </button>
            </div>
          </fieldset>
        )}
      </div>
    </div>
  );
}
