/** Keep persisted hours compatible with the library while editing in whole seconds. */
export function sessionHours(minutes: number, seconds = 0): number | null {
  if (!Number.isSafeInteger(minutes) || minutes < 0 ||
      !Number.isInteger(seconds) || seconds < 0 || seconds > 59) return null;
  const totalSeconds = minutes * 60 + seconds;
  return totalSeconds > 0 && Number.isSafeInteger(totalSeconds) ? totalSeconds / 3600 : null;
}

export function formatSessionDuration(hours: number): string {
  const total = Math.round(hours * 3600);
  const h = Math.floor(total / 3600);
  const m = Math.floor(total / 60) % 60;
  const s = total % 60;
  return [h && `${h}h`, m && `${m}m`, s && `${s}s`].filter(Boolean).join(' ') || '0m';
}
