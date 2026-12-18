// Reads clock times and durations from the user's own words (English, Malay, Indonesian).
// Small models often change numbers, so the model only picks from what is found here.
const WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, 'forty-five': 45, fifty: 50, sixty: 60, ninety: 90,
  satu: 1, dua: 2, tiga: 3, empat: 4, lima: 5, enam: 6, tujuh: 7, delapan: 8, lapan: 8, sembilan: 9, sepuluh: 10, sebelas: 11 };
const MORNING = /\b(morning|dawn|pagi|subuh)\b/, LATER = /\b(afternoon|evening|tonight|night|siang|sore|petang|tengah hari|malam)\b/, NIGHT = /\b(night|tonight|malam)\b/;
const UNIT = '(hours?|hrs?|minutes?|mins?|seconds?|secs?|jam|menit|minit|detik|saat)';

const normalise = text => String(text).toLowerCase().replace(/\b([ap])\.\s?m\b\.?/g, '$1m').replace(/[a-z]+(?:-[a-z]+)?/g, w => WORDS[w] ?? w);
export const formatClock = (h, m) => `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;

// "Set an alarm for 8 pm" -> ["8:00 PM"]. A bare "at 8" gives both "8:00 AM" and "8:00 PM".
export function findTimes(text) {
  const found = [], add = (h, m) => { const t = formatClock(h, m); if (!found.includes(t)) found.push(t); };
  let s = normalise(text);
  const part = MORNING.test(s) ? 'am' : LATER.test(s) ? 'pm' : '';
  const place = (hour, minute, half, zeroPadded) => {
    if (hour > 23 || minute > 59) return;
    if (half) { if (hour >= 1 && hour <= 12) add(hour % 12 + (half === 'pm' ? 12 : 0), minute); return; }
    if (hour > 12 || hour === 0 || zeroPadded) return add(hour, minute);
    if (part) return add(part === 'am' || (hour === 12 && NIGHT.test(s)) ? hour % 12 : hour % 12 + 12, minute);
    add(hour % 12, minute); add(hour % 12 + 12, minute);
  };
  s = s.replace(new RegExp(`(?<![:.\\d])\\d+\\s*-?${UNIT}\\b(?!\\s*\\d)`, 'g'), ' ');
  s = s.replace(/\b(half|quarter) (past|to) (\d{1,2})\b(?:\s*(am|pm)\b)?/g, (_, what, way, h, half) => {
    const total = (Number(h) * 60 + (way === 'to' ? -1 : 1) * (what === 'half' ? 30 : 15) + 720) % 720;
    place(Math.floor(total / 60) || 12, total % 60, half); return ' ';
  });
  s = s.replace(/\b(\d{1,2})[:.](\d{2})\b(?:\s*(am|pm)\b)?/g, (_, h, m, half) => { place(Number(h), Number(m), half, h.length === 2 && h[0] === '0'); return ' '; });
  s = s.replace(/\b(\d{1,2})\s*(am|pm)\b/g, (_, h, half) => { place(Number(h), 0, half); return ' '; });
  s = s.replace(/\b(?:at|for|by|around|to|jam|pukul)\s+(\d{1,2})\b(?!\s*%)/g, (_, h) => { place(Number(h), 0); return ' '; });
  if (!found.length) {
    if (/\bmidnight|tengah malam\b/.test(s)) add(0, 0);
    else if (/\b(noon|midday|tengah hari)\b/.test(s)) add(12, 0);
  }
  return found;
}

// "1 minute and 30 seconds" -> 90. Returns 0 when no duration is mentioned.
export function findDuration(text) {
  let total = 0;
  for (const [, n, unit] of normalise(text).matchAll(new RegExp(`(\\d+)\\s*-?\\s*${UNIT}\\b`, 'g'))) total += Number(n) * (/^(h|jam)/.test(unit) ? 3600 : /^m/.test(unit) ? 60 : 1);
  return total <= 86400 ? total : 0;
}
