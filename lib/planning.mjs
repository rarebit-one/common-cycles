// Planning overlays: dated events with readiness lead times. Standalone and dependency-free,
// so the file can be copied into another project as-is. Event files are private input; this
// repo publishes no events and never loads them implicitly.
//
// Dates are ISO civil dates (YYYY-MM-DD) and windows are inclusive. A milestone is due
// lead_days calendar days before the occurrence start. "annual" repeats the window on the same
// month and day each year, starting with the window's own year. Holidays whose date moves
// from year to year must be listed as separate "once" events.

const DAY_MS = 86_400_000;
const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;
const MARKET = /^[A-Z]{2}$/;
export const MAX_LEAD_DAYS = 3660;
export const CONFIDENCE = ["hypothesis", "supported", "confirmed"];
export const RECURRENCE = ["once", "annual"];
const EVENT_KEYS = ["id", "name", "type", "source_markets", "destinations", "window", "confidence", "sources", "readiness", "notes", "recurrence"];

const parse = (value) => {
  const [, y, m, d] = ISO.exec(value).map(Number);
  // setUTCFullYear keeps years 0000-0099 literal; Date.UTC would map them to 19xx.
  return new Date(Date.UTC(2000, m - 1, d)).setUTCFullYear(y);
};
const toIso = (ms) => new Date(ms).toISOString().slice(0, 10);
const isIsoDate = (value) => typeof value === "string" && ISO.test(value) && toIso(parse(value)) === value;
const addDays = (date, days) => toIso(parse(date) + days * DAY_MS);
const spanDays = (a, b) => Math.round((parse(b) - parse(a)) / DAY_MS) + 1;
const sameKeys = (obj, keys) =>
  obj && typeof obj === "object" && !Array.isArray(obj) && JSON.stringify(Object.keys(obj).sort()) === JSON.stringify([...keys].sort());
const text = (v) => typeof v === "string" && v.trim() !== "";
const withYear = (date, year) => `${String(year).padStart(4, "0")}${date.slice(4)}`;

function checkMarkets(list, path, errs) {
  if (!Array.isArray(list) || !list.length) return errs.push(`${path} must be a non-empty array`);
  list.forEach((c, i) => {
    if (typeof c !== "string" || !MARKET.test(c)) errs.push(`${path}[${i}] must be a two-letter uppercase code`);
  });
  if (new Set(list).size !== list.length) errs.push(`${path} repeats a code`);
}

function checkEvent(e, p, errs) {
  if (!sameKeys(e, EVENT_KEYS)) return errs.push(`${p} keys must be exactly ${EVENT_KEYS.join(", ")}`);
  for (const k of ["id", "name", "type"]) if (!text(e[k])) errs.push(`${p}.${k} must be a non-empty string`);
  checkMarkets(e.source_markets, `${p}.source_markets`, errs);
  checkMarkets(e.destinations, `${p}.destinations`, errs);
  if (!CONFIDENCE.includes(e.confidence)) errs.push(`${p}.confidence must be one of ${CONFIDENCE.join(", ")}`);
  if (!RECURRENCE.includes(e.recurrence)) errs.push(`${p}.recurrence must be one of ${RECURRENCE.join(", ")}`);
  if (typeof e.notes !== "string") errs.push(`${p}.notes must be a string`);

  const w = e.window;
  if (!sameKeys(w, ["start", "end"])) errs.push(`${p}.window keys must be exactly start, end`);
  else if (!isIsoDate(w.start) || !isIsoDate(w.end)) errs.push(`${p}.window start and end must be ISO dates`);
  else if (w.end < w.start) errs.push(`${p}.window ends before it starts`);
  else if (e.recurrence === "annual") {
    if (w.start.endsWith("-02-29") || w.end.endsWith("-02-29")) errs.push(`${p}.window cannot recur annually on 29 February`);
    if (spanDays(w.start, w.end) > 365) errs.push(`${p}.window is longer than a year, so it cannot recur annually`);
  }

  if (!Array.isArray(e.sources)) errs.push(`${p}.sources must be an array`);
  else
    e.sources.forEach((s, i) => {
      const sp = `${p}.sources[${i}]`;
      if (!sameKeys(s, ["url", "title", "checked"])) return errs.push(`${sp} keys must be exactly url, title, checked`);
      if (typeof s.url !== "string" || !/^https:\/\/\S+$/.test(s.url)) errs.push(`${sp}.url must be an https URL`);
      if (!text(s.title)) errs.push(`${sp}.title must be a non-empty string`);
      if (!isIsoDate(s.checked)) errs.push(`${sp}.checked must be an ISO date`);
    });

  if (!Array.isArray(e.readiness)) errs.push(`${p}.readiness must be an array`);
  else
    e.readiness.forEach((r, i) => {
      const rp = `${p}.readiness[${i}]`;
      if (!sameKeys(r, ["team", "action", "lead_days"])) return errs.push(`${rp} keys must be exactly team, action, lead_days`);
      if (!text(r.team)) errs.push(`${rp}.team must be a non-empty string`);
      if (!text(r.action)) errs.push(`${rp}.action must be a non-empty string`);
      if (!Number.isInteger(r.lead_days) || r.lead_days < 0 || r.lead_days > MAX_LEAD_DAYS)
        errs.push(`${rp}.lead_days must be an integer from 0 to ${MAX_LEAD_DAYS}`);
    });
}

// Returns an array of error strings; an empty array means the document is valid.
export function validatePlanning(doc) {
  if (!sameKeys(doc, ["version", "events"])) return ["top-level keys must be exactly version, events"];
  const errs = [];
  if (doc.version !== 1) errs.push("version must be 1");
  if (!Array.isArray(doc.events)) return [...errs, "events must be an array"];
  const seen = new Set();
  doc.events.forEach((e, i) => {
    checkEvent(e, `events[${i}]`, errs);
    if (text(e?.id)) {
      if (seen.has(e.id)) errs.push(`events[${i}].id repeats ${e.id}`);
      seen.add(e.id);
    }
  });
  return errs;
}

function* occurrences(event, from, to, maxLead) {
  const { start, end } = event.window;
  if (event.recurrence !== "annual") return yield { start, end };
  const y0 = Number(start.slice(0, 4));
  const shift = Number(end.slice(0, 4)) - y0;
  // An occurrence matters only if it ends on or after `from` and starts no later than `to` plus
  // the longest lead time.
  const first = Math.max(y0, Number(from.slice(0, 4)) - 1);
  const last = Math.min(9999 - shift, Number(to.slice(0, 4)) + Math.ceil(maxLead / 365) + 1);
  for (let y = first; y <= last; y++) yield { start: withYear(start, y), end: withYear(end, y + shift) };
}

// Lists every occurrence that overlaps [from, to], or that has a milestone due inside it, in
// start order. Each result lists all of its milestones, including those due outside the range.
export function planRange(doc, from, to) {
  const errs = validatePlanning(doc);
  if (errs.length) throw new TypeError(`invalid planning document: ${errs.join("; ")}`);
  if (!isIsoDate(from) || !isIsoDate(to)) throw new RangeError("from and to must be ISO dates");
  if (to < from) throw new RangeError("to is before from");
  const out = [];
  for (const event of doc.events) {
    const maxLead = Math.max(0, ...event.readiness.map((r) => r.lead_days));
    for (const { start, end } of occurrences(event, from, to, maxLead)) {
      const milestones = event.readiness.map(({ team, action, lead_days }) => ({ team, action, lead_days, due: addDays(start, -lead_days) }));
      const overlaps = start <= to && end >= from;
      if (overlaps || milestones.some((m) => m.due >= from && m.due <= to)) out.push({ event, start, end, overlaps, milestones });
    }
  }
  const cmp = (x, y) => (x < y ? -1 : x > y ? 1 : 0);
  return out.sort((a, b) => cmp(a.start, b.start) || cmp(a.event.id, b.event.id));
}
