// Biblion Stars points and ranking.

import test from 'node:test';
import assert from 'node:assert/strict';
import { rankStars, starPoints } from '../../shared/hr/stars.js';

const w = { task: 10, on_time: 5, day_on_time: 3, day_late: 1, absent: 5, review: 10 };
const day = (state, late = 0) => ({ state, late_min: late });

test('points: tasks and on time, days on time or late, absences taken away, reviews; badges and tier', () => {
  const tasks = [{ done_on: '2026-11-03', due_date: '2026-11-03' }, { done_on: '2026-11-05', due_date: '2026-11-04' }];
  const days = [day('out'), day('out', 12), day('absent'), day('off')];
  const r = starPoints({ tasks, days, reviews: [4] }, w);
  assert.deepEqual(r.parts, { tasks: 20, on_time: 5, attendance: 3 + 1 - 5, reviews: 40 });
  assert.equal(r.total, 64);
  assert.equal(r.tier, 'bronze');
  // A full month on time, five tasks all on time, a top review.
  const perfect = starPoints({ tasks: Array(5).fill({ done_on: '2026-11-02', due_date: '2026-11-02' }), days: Array(22).fill(day('out')), reviews: [4.6] }, w);
  assert.deepEqual(perfect.badges, ['perfect_attendance', 'on_time_ace', 'top_review']);
  assert.equal(perfect.tier, 'silver');
  // Never below zero.
  assert.equal(starPoints({ tasks: [], days: [day('absent'), day('absent')], reviews: [] }, w).total, 0);
});

test('ranking: best first, ties share a rank, the most tasks earns task master', () => {
  const row = (name, total, tasks) => ({ name, total, badges: [], counts: { tasks } });
  const ranked = rankStars([row('Rumi', 80, 2), row('Arif', 120, 5), row('Bina', 80, 1)]);
  assert.deepEqual(ranked.map((r) => [r.name, r.rank]), [['Arif', 1], ['Bina', 2], ['Rumi', 2]]);
  assert.deepEqual(ranked[0].badges, ['task_master']);
});
