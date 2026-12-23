import { format, isMatch } from 'date-fns';

export type SaleWindow = { name: string; start: string; end: string };

export function isSaleWindow(value: unknown): value is SaleWindow {
  if (!value || typeof value !== 'object') return false;
  const { name, start, end } = value as SaleWindow;
  const validDate = (date: string) => typeof date === 'string' && /^\d{4}-\d\d-\d\d$/.test(date) && isMatch(date, 'yyyy-MM-dd');
  return typeof name === 'string' && !!name.trim() && name.length <= 80 &&
    validDate(start) && validDate(end) && end >= start;
}

const key = (id: string | null) => `ga-sale-windows-${id || 'local'}`;

export function loadSaleWindows(userId: string | null): SaleWindow[] {
  try {
    const saved = JSON.parse(localStorage.getItem(key(userId)) ?? '[]');
    return Array.isArray(saved) ? saved.filter(isSaleWindow) : [];
  } catch {
    return [];
  }
}

export function saveSaleWindows(userId: string | null, windows: SaleWindow[]) {
  localStorage.setItem(key(userId), JSON.stringify(windows.filter(isSaleWindow)));
  window.dispatchEvent(new Event('ga-sale-windows'));
}

// Recurring planning estimates only. Prefer a supplied date for a named event.
const seasons: [string, string, string][] = [
  ['Spring sale', '03-15', '03-22'],
  ['Days of Play', '05-25', '06-09'],
  ['Summer sale', '06-22', '07-07'],
  ['Autumn sale', '09-25', '10-02'],
  ['Black Friday', '11-20', '12-02'],
  ['Winter sale', '12-19', '01-03'],
];

export function forecastWindows(today: Date, saved: SaleWindow[]) {
  const now = format(today, 'yyyy-MM-dd');
  const year = today.getFullYear();
  const estimates = [year - 1, year, year + 1].flatMap(y =>
    seasons.map(([name, start, end]) => ({
      name, start: `${y}-${start}`, end: `${y + Number(end < start)}-${end}`, estimated: true,
    })));
  return [
    ...saved.map(s => ({ ...s, estimated: false })),
    ...estimates.filter(e => !saved.some(s =>
      s.name.trim().toLowerCase() === e.name.toLowerCase() && s.start.slice(0, 4) === e.start.slice(0, 4))),
  ].filter(s => s.end >= now).sort((a, b) => a.start.localeCompare(b.start) || Number(a.estimated) - Number(b.estimated));
}
