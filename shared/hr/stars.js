// Biblion Stars: a month's points for each person (managers and staff
// together), from what the app already records. Pure, so it is tested on
// its own.
//   tasks:   each done in the month earns `task`, and `on_time` more when
//            done by its due date;
//   days:    each working day earns `day_on_time`, or `day_late` when late;
//            an absent day takes `absent` away;
//   reviews: a shared review in the month earns `review` × its average score
//            (1–5).
// Badges for the month, and a tier by total points.

const TIERS = [{ key: 'gold', min: 300 }, { key: 'silver', min: 150 }, { key: 'bronze', min: 50 }];
const PRESENT = new Set(['in', 'break', 'out', 'incomplete']);

// tasks: [{done_on, due_date}]; days: [{state, late_min}]; reviews: [average].
export function starPoints({ tasks, days, reviews }, w) {
  const onTime = tasks.filter((x) => !x.due_date || x.done_on <= x.due_date).length;
  const present = days.filter((d) => PRESENT.has(d.state));
  const late = present.filter((d) => d.late_min > 0).length;
  const absent = days.filter((d) => d.state === 'absent').length;
  const parts = {
    tasks: tasks.length * w.task,
    on_time: onTime * w.on_time,
    attendance: (present.length - late) * w.day_on_time + late * w.day_late - absent * w.absent,
    reviews: Math.round(reviews.reduce((s, x) => s + x * w.review, 0)),
  };
  const total = Math.max(0, parts.tasks + parts.on_time + parts.attendance + parts.reviews);
  const badges = [];
  if (present.length >= 10 && !late && !absent) badges.push('perfect_attendance');
  if (tasks.length >= 5 && onTime === tasks.length) badges.push('on_time_ace');
  if (reviews.some((x) => x >= 4.5)) badges.push('top_review');
  const tier = (TIERS.find((x) => total >= x.min) || { key: '' }).key;
  return { total, parts, badges, tier, counts: { tasks: tasks.length, on_time: onTime, present: present.length, late, absent } };
}

// Ranked best first (ties share a rank, then by name); the most tasks done
// earns "task master".
export function rankStars(rows) {
  const sorted = [...rows].sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
  const most = Math.max(0, ...sorted.map((r) => r.counts.tasks));
  let rank = 0;
  return sorted.map((r, i) => {
    if (i === 0 || r.total !== sorted[i - 1].total) rank = i + 1;
    return { ...r, rank, badges: most && r.counts.tasks === most ? [...r.badges, 'task_master'] : r.badges };
  });
}
