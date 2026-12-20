import clsx from 'clsx';

const labels = ['Unrated', 'Awful', 'Bad', 'Poor', 'Weak', 'Meh', 'Decent', 'Good', 'Great', 'Amazing', 'Masterpiece'];

function scoreColor(rating: number) {
  if (rating >= 9) return 'bg-amber-400 text-black';
  if (rating >= 7) return 'bg-emerald-600 text-white';
  if (rating >= 5) return 'bg-blue-600 text-white';
  if (rating >= 3) return 'bg-orange-600 text-white';
  return 'bg-red-600 text-white';
}

export function RatingPicker({ rating, onChange }: { rating: number; onChange: (rating: number) => void }) {
  const whole = Math.floor(rating);
  const decimal = Math.round((rating - whole) * 10);
  return (
    <fieldset className="min-w-0 space-y-2">
      <legend className="sr-only">Your rating</legend>
      <div className="flex items-center justify-between gap-2 text-xs text-white/60">
        <span>Your rating</span>
        {rating > 0 && <button type="button" className="ml-auto p-1 text-purple-300" onClick={() => onChange(0)}>Clear</button>}
        <strong className="text-sm text-white" aria-live="polite">
          {rating > 0 && `${rating.toFixed(1)} · `}{labels[Math.round(rating)]}
        </strong>
      </div>
      <div className="grid grid-cols-10 gap-1">
        {Array.from({ length: 10 }, (_, i) => i + 1).map(n => (
          <button key={n} type="button" aria-pressed={whole === n} onClick={() => onChange(n)}
            className={clsx('h-9 rounded-lg text-xs font-bold', whole === n ? scoreColor(n)
              : n < whole ? 'bg-white/15 text-white' : 'bg-white/5 text-white/70 hover:bg-white/10')}>
            {n}
          </button>
        ))}
      </div>
      {whole > 0 && whole < 10 && (
        <div className="grid grid-cols-10 gap-1">
          {Array.from({ length: 10 }, (_, i) => i).map(d => (
            <button key={d} type="button" aria-label={`${whole}.${d}`} aria-pressed={decimal === d}
              onClick={() => onChange(whole + d / 10)}
              className={clsx('h-8 rounded-lg text-xs', decimal === d ? 'bg-purple-600 text-white' : 'bg-white/5 text-white/60 hover:bg-white/10')}>
              .{d}
            </button>
          ))}
        </div>
      )}
    </fieldset>
  );
}
