const chapterNames: Record<string, string> = {
  title: 'Overview', opening: 'Overview', hours: 'Time played', numbers: 'By the numbers',
  top3: 'Top 3', 'vs-week': 'Compared with last week', 'vs-last': 'Previous period',
  'session-week': 'Session of the week', 'ai-opening': 'AI introduction', 'ai-closing': 'AI summary',
  odds: 'Completion odds', ignored: 'Games on hold', 'awards-summary': 'Awards',
};

/** Yearly chapter keys are already display names. Other periods use slugs. */
export function recapChapter(key: string | number | bigint | null, index: number): string {
  if (typeof key !== 'string' || !key.trim()) return 'Chapter ' + (index + 1);
  if (Object.hasOwn(chapterNames, key)) return chapterNames[key];
  if (!/^[a-z0-9-]+$/.test(key)) return key;
  return key[0].toUpperCase() + key.slice(1).replaceAll('-', ' ');
}
