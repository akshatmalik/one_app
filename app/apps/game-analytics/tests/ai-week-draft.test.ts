import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseWeekDraft, weekOptions } from '../lib/ai-week-draft';
import type { StoredWeeklyPlan } from '../lib/weekly-plan-storage';
import type { Game } from '../lib/types';

const today = '2026-01-06';
const first: Game = {
  id: 'first', name: 'First', status: 'In Progress', queuePosition: 1,
  playLogs: [{ id: 'p', date: today, hours: 0.25 }],
  price: 0, rating: 0, hours: 0, userId: 'local', createdAt: '', updatedAt: '',
};
const queue: Game[] = [
  first,
  { ...first, id: 'ended', status: 'Completed' },
  { ...first, id: 'unlisted', queuePosition: undefined },
  { ...first, id: 'second', status: 'Not Started', name: 'Second', queuePosition: 2 },
];
const draft: StoredWeeklyPlan = {
  weekStart: '2026-01-05', weekEnd: '2026-01-11', weeklyHoursBudget: 4, generatedAt: today,
  entryState: { '2026-01-07__first': { done: true, actualHours: 1 } },
  entries: ['Mon', 'Tue', 'Wed', 'Thu'].map((day, i) => ({
    day, dayIndex: i + 1, date: '2026-01-0' + (i + 5), gameId: 'first', gameName: 'First',
    plannedHours: 1, chemistryScore: 0, reason: 'default',
  })),
};
const options = weekOptions(draft, queue, queue, today);
const parse = (raw: string) => parseWeekDraft(raw, draft, options, queue, today);

test('only unplayed, unchecked sessions and eligible queue titles reach AI', () => {
  assert.deepEqual(options.slots.map(s => s.day), ['Thu']);
  assert.deepEqual(options.eligible.map(g => g.id), ['first', 'second']);
});

test('model output cannot change slot dates, hours, or saved progress', () => {
  const preview = parse('[{"game":1,"reason":"Fresh start","plannedHours":42,"date":"2026-02-01","done":true}]');
  assert.ok(preview);
  assert.deepEqual(preview.entries.slice(0, 3), draft.entries.slice(0, 3));
  assert.deepEqual(preview.entryState, draft.entryState);
  assert.equal(preview.entries[3].gameId, 'second');
  assert.equal(preview.entries[3].reason, 'Fresh start');
  assert.equal(preview.entries[3].date, '2026-01-08');
  assert.equal(preview.entries[3].plannedHours, 1);
  assert.equal(draft.entries[3].gameId, 'first');
});

test('reject incorrect game indices, malformed reasons, and wrong slot counts', () => {
  for (const game of [-1, 2, 0.5, '1', null]) {
    assert.equal(parse(JSON.stringify([{ game, reason: 'pick' }])), null);
  }
  for (const raw of ['invalid', '[]', '[null]', '[{"game":1,"reason":" "}]', '[{"game":0,"reason":"ok"},{}]']) {
    assert.equal(parse(raw), null);
  }
});
