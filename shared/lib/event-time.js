// An event's hours as people say them: "6:30 – 9:00 pm", "10:00 am – 1:00 pm",
// "11:00 am – 12:00 noon"; in Bangla with the part of the day before each
// ("সন্ধ্যা ৬:৩০ – রাত ৯:০০"). This works out the clock times and which
// part of the day each falls in; the words come from whoever shows it.

// The part of the day of "HH:MM" (24 hours), and the time on a 12-hour clock.
function clockOf(hhmm) {
  const [h, m] = String(hhmm).split(':').map(Number);
  const part = h < 4 ? 'late' : h < 6 ? 'dawn' : h < 12 ? 'morning' : h === 12 && !m ? 'noon' : h < 15 ? 'midday' : h < 18 ? 'afternoon' : h < 20 ? 'evening' : 'night';
  return { part, time: `${h % 12 || 12}:${String(m).padStart(2, '0')}` };
}

// From start to end: {from, to, a, b} (the times and their parts of the day).
export function hoursOf(start, end) {
  const a = clockOf(start);
  const b = clockOf(end);
  return { from: a.time, to: b.time, a: a.part, b: b.part };
}
