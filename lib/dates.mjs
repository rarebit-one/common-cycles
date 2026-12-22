// Calendar-date helpers. Every value is a plain ISO date (YYYY-MM-DD), computed in UTC so
// that the host timezone can never move a date.

const DAY_MS = 86_400_000;
const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isIsoDate(value) {
  if (typeof value !== "string" || !ISO.test(value)) return false;
  return toIso(parse(value)) === value;
}

export function parse(value) {
  const m = ISO.exec(value);
  if (!m) throw new TypeError(`not an ISO date: ${value}`);
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

export function toIso(ms) {
  return new Date(ms).toISOString().slice(0, 10);
}

export function addDays(date, days) {
  return toIso(parse(date) + days * DAY_MS);
}

// Days from a to b, inclusive of both ends.
export function spanDays(a, b) {
  return Math.round((parse(b) - parse(a)) / DAY_MS) + 1;
}

// 1 = Monday … 7 = Sunday (ISO 8601 numbering).
export function isoWeekday(date) {
  return ((new Date(parse(date)).getUTCDay() + 6) % 7) + 1;
}

export function isWeekend(date) {
  return isoWeekday(date) >= 6;
}

export function* eachDay(start, end) {
  for (let t = parse(start), stop = parse(end); t <= stop; t += DAY_MS) yield toIso(t);
}
