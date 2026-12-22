// Working-day counts per country and across countries. A date is a working day when it is a
// weekday that is not a holiday, or a listed makeup workday. A count is final only when every
// date falls inside a verified overlay's coverage.
import { eachDay, isIsoDate, isWeekend } from "./dates.mjs";
import { COUNTRIES, readJson } from "./data.mjs";

export const OVERRIDE_KINDS = ["off", "work"];

// Private overrides, such as an office closure, use this shape:
//   { "overrides": [{ "country": "SG", "date": "2027-03-01", "kind": "off", "name": "..." }] }
// They stay local and are never published. An override changes the answer for that date but
// cannot make a count final: the published coverage still decides that.
export function validateOverrides(file) {
  const errs = [];
  if (!file || typeof file !== "object" || !Array.isArray(file.overrides)) return ["overrides file must be an object with an overrides array"];
  const seen = new Set();
  file.overrides.forEach((o, i) => {
    if (!COUNTRIES.includes(o?.country)) errs.push(`overrides[${i}].country must be one of ${COUNTRIES.join(", ")}`);
    if (!isIsoDate(o?.date)) errs.push(`overrides[${i}].date must be an ISO date`);
    if (!OVERRIDE_KINDS.includes(o?.kind)) errs.push(`overrides[${i}].kind must be off or work`);
    if (typeof o?.name !== "string" || !o.name.trim()) errs.push(`overrides[${i}].name must be a non-empty string`);
    const key = `${o?.country}:${o?.date}`;
    if (seen.has(key)) errs.push(`overrides[${i}] repeats ${key}`);
    seen.add(key);
  });
  return errs;
}

export function loadOverrides(paths = []) {
  const all = [];
  for (const path of paths) {
    const file = readJson(path);
    const errs = validateOverrides(file);
    if (errs.length) throw new TypeError(`${path}: ${errs.join("; ")}`);
    all.push(...file.overrides);
  }
  return all;
}

export function buildIndex(overlays, overrides = []) {
  const index = new Map(COUNTRIES.map((c) => [c, { overlays: [], overrides: new Map() }]));
  for (const o of overlays) {
    index.get(o.country)?.overlays.push({
      status: o.status,
      coverage: o.coverage,
      holidays: new Map(o.holidays.map((d) => [d.date, d.name])),
      workdays: new Map(o.workdays.map((d) => [d.date, d.name])),
    });
  }
  for (const o of overrides) index.get(o.country).overrides.set(o.date, o);
  return index;
}

// Classifies one date for one country.
export function classify(index, country, date) {
  const entry = index.get(country);
  if (!entry) throw new RangeError(`unknown country ${country}`);
  const overlay = entry.overlays.find((o) => date >= o.coverage.start && date <= o.coverage.end);
  const override = entry.overrides.get(date);
  let working;
  let reason;
  if (override) {
    working = override.kind === "work";
    reason = `override: ${override.name}`;
  } else if (overlay?.workdays.has(date)) {
    working = true;
    reason = `workday: ${overlay.workdays.get(date)}`;
  } else if (overlay?.holidays.has(date)) {
    working = false;
    reason = `holiday: ${overlay.holidays.get(date)}`;
  } else {
    working = !isWeekend(date);
    reason = working ? "weekday" : "weekend";
  }
  const covered = Boolean(overlay);
  return { date, working, reason, covered, verified: covered && overlay.status === "verified" };
}

// Counts working days from start to end inclusive. Returns per-country results and the shared
// count, where a date counts only if every listed country works it.
export function countRange(index, start, end, countries = COUNTRIES) {
  if (!isIsoDate(start) || !isIsoDate(end) || start > end) throw new RangeError(`bad range ${start}..${end}`);
  countries = [...new Set(countries)];
  if (!countries.length) throw new RangeError("Select at least one country");
  const per = Object.fromEntries(countries.map((c) => [c, { working: 0, final: true, unverified: [] }]));
  const shared = { working: 0, final: true };
  for (const date of eachDay(start, end)) {
    let all = true;
    for (const c of countries) {
      const day = classify(index, c, date);
      if (day.working) per[c].working++;
      else all = false;
      if (!day.verified) {
        per[c].final = false;
        per[c].unverified.push(date);
      }
    }
    if (all) shared.working++;
  }
  shared.final = countries.every((c) => per[c].final);
  return { start, end, countries: per, shared };
}
