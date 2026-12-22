'use client';

import { useMemo, useState } from 'react';
import { formatSessionDuration, sessionHours } from '../lib/session-duration';
import { X, Plus, Trash2, Clock, Calendar, MessageSquare } from 'lucide-react';
import { Game, PlayLog, SessionMood, SessionVibe, SessionContext } from '../lib/types';
import { parseLocalDate, toDateKey } from '../lib/calculations';
import { v4 as uuidv4 } from 'uuid';
import clsx from 'clsx';

interface PlayLogModalProps {
  game: Game;
  onSave: (playLogs: PlayLog[]) => Promise<void>;
  onClose: () => void;
  defaultDate?: string;
}

export function PlayLogModal({ game, onSave, onClose, defaultDate }: PlayLogModalProps) {
  const [logs, setLogs] = useState<PlayLog[]>(game.playLogs || []);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  // Keep storage in append order like timer/quick logs. Render newest first,
  // using insertion order to break ties between sessions on the same day.
  const displayLogs = useMemo(() => [...logs].reverse().sort((a, b) => b.date.localeCompare(a.date)), [logs]);
  const [newLog, setNewLog] = useState<{
    date: string;
    minutes: string;
    seconds: string;
    notes: string;
    mood?: SessionMood;
    vibe?: SessionVibe;
    context?: SessionContext;
  }>({
    date: defaultDate || toDateKey(new Date()),
    minutes: '',
    seconds: '',
    notes: '',
  });

  const hours = sessionHours(Number(newLog.minutes), Number(newLog.seconds));
  const hasDraft = !!(newLog.minutes || newLog.seconds || newLog.notes.trim() || newLog.mood || newLog.vibe || newLog.context);
  const valid = hours !== null && !!newLog.date;
  const changed = logs !== game.playLogs && (logs.length > 0 || !!game.playLogs?.length);
  const canSave = hasDraft ? valid : changed;
  const appendDraft = (): PlayLog[] => {
    if (hours === null || !newLog.date) return logs;
    return [...logs, {
      id: uuidv4(),
      date: newLog.date,
      hours,
      ...(newLog.notes.trim() && { notes: newLog.notes.trim() }),
      ...(newLog.mood && { mood: newLog.mood }),
      ...(newLog.vibe && { vibe: newLog.vibe }),
      ...(newLog.context && { context: newLog.context }),
    }];
  };

  const addLog = () => {
    if (!valid) return;
    setLogs(appendDraft());
    setNewLog({ date: toDateKey(new Date()), minutes: '', seconds: '', notes: '' });
  };

  const removeLog = (id: string) => {
    setLogs(logs.filter(l => l.id !== id));
  };

  const handleSave = async () => {
    if (loading || !canSave) return;
    setError(false);
    setLoading(true);
    try {
      await onSave(appendDraft());
      onClose();
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  };

  const totalLoggedHours = logs.reduce((sum, log) => sum + log.hours, 0);
  const totalHours = game.hours + totalLoggedHours; // Baseline + logged hours

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-[#12121a] border border-white/5 rounded-2xl w-full max-w-lg max-h-[90vh] overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-white/5">
          <div>
            <h2 className="text-lg font-semibold text-white">Play Sessions</h2>
            <p className="text-xs text-white/40 mt-0.5">{game.name}</p>
          </div>
          <button
            aria-label="Close sessions"
            disabled={loading}
            onClick={onClose}
            className="text-white/40 hover:text-white/70 hover:bg-white/5 rounded-lg p-1.5 transition-all"
          >
            <X size={20} />
          </button>
        </div>

        <fieldset disabled={loading} className="overflow-y-auto min-h-0 min-w-0">
        {/* Stats Bar */}
        <div className="px-4 py-3 bg-white/[0.02] border-b border-white/5 flex items-center gap-4">
          <div>
            <div className="text-xs text-white/40">Baseline</div>
            <div className="text-lg font-semibold text-white/40">{formatSessionDuration(game.hours)}</div>
          </div>
          <div>
            <div className="text-xs text-white/40">Logged</div>
            <div className="text-lg font-semibold text-purple-400">{formatSessionDuration(totalLoggedHours)}</div>
          </div>
          <div>
            <div className="text-xs text-white/40">Total</div>
            <div className="text-lg font-semibold text-white">{formatSessionDuration(totalHours)}</div>
          </div>
        </div>

        {/* Add New Log */}
        <div className="p-4 border-b border-white/5">
          <div className="text-xs font-medium text-white/50 mb-2">Log a Session</div>
          <div className="grid grid-cols-2 sm:grid-cols-[minmax(0,1fr)_6rem_6rem] gap-2 text-xs text-white/70">
            <label className="col-span-2 sm:col-span-1">Date
              <input type="date" value={newLog.date}
                onChange={e => setNewLog({ ...newLog, date: e.target.value })}
                className="mt-1 block w-full min-w-0 p-2 bg-white/5 text-white rounded-lg" />
            </label>
            <label>Minutes
              <input type="number" inputMode="numeric" step={1} min={0} value={newLog.minutes}
                onChange={e => setNewLog({ ...newLog, minutes: e.target.value })}
                placeholder="0"
                className="mt-1 block w-full p-2 bg-white/5 text-white rounded-lg" />
            </label>
            <label>Seconds
              <input type="number" inputMode="numeric" step={1} min={0} max={59} value={newLog.seconds}
                onChange={e => setNewLog({ ...newLog, seconds: e.target.value })}
                placeholder="0"
                className="mt-1 block w-full p-2 bg-white/5 text-white rounded-lg" />
            </label>
          </div>
          <div className="mt-2 flex gap-2">
            {[15, 30, 60, 90].map(value => (
              <button key={value} onClick={() => setNewLog({ ...newLog, minutes: String(value), seconds: '' })}
                aria-pressed={hours === value / 60}
                className="flex-1 rounded-lg bg-white/5 py-1.5 text-xs text-white/70 aria-pressed:bg-purple-500/20 aria-pressed:text-purple-200">
                {value}m
              </button>
            ))}
          </div>
          <label className="block mt-3 text-xs text-white/70">
            Session notes (optional)
            <textarea rows={2} value={newLog.notes}
              onChange={e => setNewLog({ ...newLog, notes: e.target.value })}
              placeholder="Where should you pick up next time?"
              className="block w-full mt-1 p-2 bg-white/5 text-white rounded-lg placeholder:text-white/40" />
          </label>

          {/* Mood & Vibe Tags */}
          <div className="mt-3 space-y-2">
            <div>
              <label className="block text-[10px] text-white/30 mb-1.5">Mood (optional)</label>
              <div className="flex flex-wrap gap-1.5">
                {([
                  { value: 'great', label: '🔥 Great', color: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/20' },
                  { value: 'good', label: '👍 Good', color: 'bg-blue-500/15 text-blue-400 border-blue-500/20' },
                  { value: 'meh', label: '😐 Meh', color: 'bg-yellow-500/15 text-yellow-400 border-yellow-500/20' },
                  { value: 'grind', label: '💪 Grind', color: 'bg-orange-500/15 text-orange-400 border-orange-500/20' },
                ] as const).map(opt => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setNewLog({ ...newLog, mood: newLog.mood === opt.value ? undefined : opt.value })}
                    className={clsx(
                      'px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-all',
                      newLog.mood === opt.value
                        ? opt.color
                        : 'bg-white/[0.02] text-white/30 border-white/5 hover:border-white/10',
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="block text-[10px] text-white/30 mb-1.5">Vibe (optional)</label>
              <div className="flex gap-1.5 flex-wrap">
                {([
                  { value: 'wind-down', label: '🌙 Wind-down' },
                  { value: 'competitive', label: '⚔️ Competitive' },
                  { value: 'exploration', label: '🗺️ Exploration' },
                  { value: 'story', label: '📖 Story' },
                  { value: 'achievement-hunting', label: '🏆 Achievements' },
                  { value: 'social', label: '👥 Social' },
                ] as const).map(opt => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setNewLog({ ...newLog, vibe: newLog.vibe === opt.value ? undefined : opt.value })}
                    className={clsx(
                      'px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-all',
                      newLog.vibe === opt.value
                        ? 'bg-purple-500/15 text-purple-400 border-purple-500/20'
                        : 'bg-white/[0.02] text-white/30 border-white/5 hover:border-white/10',
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="block text-[10px] text-white/30 mb-1.5">Who&apos;d you play with? (optional)</label>
              <div className="flex gap-1.5 flex-wrap">
                {([
                  { value: 'solo', label: '🎮 Solo' },
                  { value: 'co-op', label: '🤝 Co-op' },
                  { value: 'online', label: '🌐 Online' },
                  { value: 'couch-co-op', label: '🛋️ Couch Co-op' },
                  { value: 'stream', label: '📺 Streamed' },
                ] as const).map(opt => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setNewLog({ ...newLog, context: newLog.context === opt.value ? undefined : opt.value })}
                    className={clsx(
                      'px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-all',
                      newLog.context === opt.value
                        ? 'bg-cyan-500/15 text-cyan-400 border-cyan-500/20'
                        : 'bg-white/[0.02] text-white/30 border-white/5 hover:border-white/10',
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <button onClick={addLog} disabled={!valid}
            className="mt-3 flex w-full items-center justify-center gap-1 rounded-lg py-2 bg-purple-500/15 text-purple-200 text-xs font-semibold hover:bg-purple-500/25 disabled:opacity-50">
            <Plus size={14} /> Add another session
          </button>
        </div>

        {/* Logs List */}
        <div className="p-4 space-y-2">
          {logs.length === 0 ? (
            <div className="text-center py-8">
              <Clock size={32} className="mx-auto mb-2 text-white/10" />
              <p className="text-white/30 text-sm">No sessions logged yet</p>
              <p className="text-white/20 text-xs mt-1">Add your first play session above</p>
            </div>
          ) : (
            displayLogs.map((log) => (
              <div
                key={log.id}
                className="group flex items-start gap-3 p-3 bg-white/[0.02] hover:bg-white/[0.04] border border-white/5 rounded-xl transition-all"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Calendar size={12} className="text-white/30" />
                    <span className="text-sm text-white/70">
                      {parseLocalDate(log.date).toLocaleDateString('en-US', {
                        weekday: 'short',
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                      })}
                    </span>
                    <span className="text-xs px-2 py-0.5 bg-purple-500/20 text-purple-400 rounded-full font-medium">
                      {formatSessionDuration(log.hours)}
                    </span>
                  </div>
                  {(log.mood || log.vibe || log.context) && (
                    <div className="flex items-center gap-1.5 mt-1">
                      {log.mood && (
                        <span className={clsx(
                          'text-[9px] px-1.5 py-0.5 rounded-full',
                          log.mood === 'great' && 'bg-emerald-500/10 text-emerald-400',
                          log.mood === 'good' && 'bg-blue-500/10 text-blue-400',
                          log.mood === 'meh' && 'bg-yellow-500/10 text-yellow-400',
                          log.mood === 'grind' && 'bg-orange-500/10 text-orange-400',
                        )}>
                          {log.mood === 'great' && '🔥'} {log.mood === 'good' && '👍'} {log.mood === 'meh' && '😐'} {log.mood === 'grind' && '💪'} {log.mood}
                        </span>
                      )}
                      {log.vibe && (
                        <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-purple-500/10 text-purple-400">
                          {log.vibe}
                        </span>
                      )}
                      {log.context && (
                        <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-cyan-500/10 text-cyan-400">
                          {log.context === 'solo' && '🎮'} {log.context === 'co-op' && '🤝'} {log.context === 'online' && '🌐'} {log.context === 'couch-co-op' && '🛋️'} {log.context === 'stream' && '📺'} {log.context}
                        </span>
                      )}
                    </div>
                  )}
                  {log.notes && (
                    <div className="flex items-start gap-2 mt-1.5">
                      <MessageSquare size={10} className="text-white/20 mt-0.5" />
                      <span className="text-xs break-words text-white/65">{log.notes}</span>
                    </div>
                  )}
                </div>
                <button
                  onClick={() => removeLog(log.id)}
                  aria-label="Remove session"
                  className="p-1.5 text-white/50 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-all"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))
          )}
        </div>

        </fieldset>
        {error && <p role="alert" className="px-4 py-2 text-xs text-amber-300">Couldn’t save sessions. Your edits are still here. Try again.</p>}
        {hasDraft && !valid && <p className="px-4 py-2 text-xs text-amber-300">Enter a date and a positive duration with 0–59 seconds.</p>}

        {/* Footer Actions */}
        <div className="p-4 border-t border-white/5 flex gap-3">
          <button
            onClick={onClose}
            disabled={loading}
            className="flex-1 px-4 py-2.5 bg-white/5 text-white/70 rounded-lg hover:bg-white/10 transition-all text-sm font-medium disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={loading || !canSave}
            className="flex-1 px-4 py-2.5 bg-purple-600 text-white rounded-lg hover:bg-purple-500 transition-all text-sm font-medium disabled:opacity-50"
          >
            {loading ? 'Saving...' : 'Save Sessions'}
          </button>
        </div>
      </div>
    </div>
  );
}
