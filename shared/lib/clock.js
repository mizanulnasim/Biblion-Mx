// A time of day as people say it, on a 12-hour clock: "6:30 pm", "9:00 am",
// "12:00 pm" (noon), "12:15 am"; in Bangla with the part of the day before
// it ("সন্ধ্যা ৬:৩০"). Hours from one time to another: "9:00 am – 5:00 pm",
// "6:30 – 9:00 pm", "সন্ধ্যা ৬:৩০ – রাত ৯:০০". The one place this is worked
// out, for the pages and the server alike: `say(id, params)` gives the words
// in the reader's language, and whoever shows it writes the digits. Stored
// times stay "HH:MM" (24 hours).

// A stored time of day.
export const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

const PART = { late: 'time.late', dawn: 'time.dawn', morning: 'time.morning', midday: 'time.midday', afternoon: 'time.afternoon', evening: 'time.evening', night: 'time.night' };

// The part of the day of "HH:MM" (its word), and the time on a 12-hour clock.
function clockOf(say, hhmm) {
  const [h, m] = String(hhmm).split(':').map(Number);
  const part = h < 4 ? 'late' : h < 6 ? 'dawn' : h < 12 ? 'morning' : h < 15 ? 'midday' : h < 18 ? 'afternoon' : h < 20 ? 'evening' : 'night';
  return { a: say(PART[part]), time: `${h % 12 || 12}:${String(m).padStart(2, '0')}` };
}

// One time, from "HH:MM"; nothing for none.
export function timeText(say, hhmm) {
  return hhmm ? say('time.one', clockOf(say, hhmm)) : '';
}

// From start to end; the part of the day is said once where both share it.
export function hoursText(say, start, end) {
  const a = clockOf(say, start);
  const b = clockOf(say, end);
  return say(a.a === b.a ? 'time.range_same' : 'time.range', { from: a.time, to: b.time, a: a.a, b: b.a });
}
