// Checks the published files against the contract and the calendar rule. Each check returns a
// list of problems; an empty list means valid.
import { basename, dirname } from "node:path";
import { isIsoDate, addDays, isWeekend, spanDays } from "./dates.mjs";
import { buildYear, QUARTERS, TIMEZONE } from "./rule.mjs";
import { COUNTRIES, listCycleFiles, listOverlayFiles, readJson, ROOT } from "./data.mjs";

export const CYCLE_KEYS = ["year", "timezone", "quarters", "cycles", "free_weeks"];
export const OVERLAY_KEYS = ["country", "year", "status", "scope", "coverage", "sources", "holidays", "workdays", "notes"];
export const STATUSES = ["verified", "partial"];

const sameKeys = (obj, keys) =>
  obj && typeof obj === "object" && !Array.isArray(obj) && JSON.stringify(Object.keys(obj).sort()) === JSON.stringify([...keys].sort());

export function validateCycles(file, { year } = {}) {
  const errs = [];
  if (!sameKeys(file, CYCLE_KEYS)) return [`top-level keys must be exactly ${CYCLE_KEYS.join(", ")}`];
  if (year !== undefined && file.year !== year) errs.push(`year ${file.year} does not match file name ${year}`);
  if (file.timezone !== TIMEZONE) errs.push(`timezone must be ${TIMEZONE}`);
  if (!sameKeys(file.quarters, QUARTERS)) return [...errs, "quarters must hold exactly Q1, Q2, Q3, Q4"];
  const start = file.quarters.Q1?.start;
  if (!isIsoDate(start)) return [...errs, "quarters.Q1.start must be an ISO date"];
  // The year must start in the week around 1 January of its own year.
  if (spanDays(`${file.year - 1}-12-25`, start) < 1 || spanDays(start, `${file.year}-01-04`) < 1)
    errs.push(`Q1 start ${start} is not in the week around ${file.year}-01-01`);
  let expected;
  try {
    expected = buildYear(file.year, start);
  } catch (err) {
    return [...errs, err.message];
  }
  // A key-by-key comparison gives a precise message for the first difference.
  for (const q of QUARTERS)
    for (const k of ["start", "end"])
      if (file.quarters[q]?.[k] !== expected.quarters[q][k])
        errs.push(`quarters.${q}.${k} is ${file.quarters[q]?.[k]}, rule gives ${expected.quarters[q][k]}`);
  for (const [list, keys] of [
    ["cycles", ["id", "quarter", "start", "end"]],
    ["free_weeks", ["quarter", "start", "end", "anchor"]],
  ]) {
    if (!Array.isArray(file[list]) || file[list].length !== expected[list].length) {
      errs.push(`${list} must hold ${expected[list].length} entries`);
      continue;
    }
    file[list].forEach((entry, i) => {
      if (!sameKeys(entry, keys)) return errs.push(`${list}[${i}] keys must be exactly ${keys.join(", ")}`);
      for (const k of keys)
        if (entry[k] !== expected[list][i][k]) errs.push(`${list}[${i}].${k} is ${entry[k]}, rule gives ${expected[list][i][k]}`);
    });
  }
  return errs;
}

// Consecutive years must tile with no gap or overlap.
export function validateSequence(files) {
  const errs = [];
  const sorted = [...files].sort((a, b) => a.year - b.year);
  for (let i = 1; i < sorted.length; i++) {
    const prev = sorted[i - 1];
    const next = sorted[i];
    if (next.year !== prev.year + 1) errs.push(`missing cycle year between ${prev.year} and ${next.year}`);
    else if (next.quarters?.Q1?.start !== addDays(prev.quarters?.Q4?.end, 1))
      errs.push(`${next.year} must start the day after ${prev.year} ends (${addDays(prev.quarters.Q4.end, 1)})`);
  }
  return errs;
}

function checkDays(errs, label, days, coverage) {
  if (!Array.isArray(days)) return errs.push(`${label} must be an array`);
  let prev = "";
  days.forEach((d, i) => {
    if (!sameKeys(d, ["date", "name"])) return errs.push(`${label}[${i}] keys must be exactly date, name`);
    if (!isIsoDate(d.date)) return errs.push(`${label}[${i}].date ${d.date} is not an ISO date`);
    if (typeof d.name !== "string" || !d.name.trim()) errs.push(`${label}[${i}].name must be a non-empty string`);
    if (d.date <= prev) errs.push(`${label} must be sorted with no duplicates (${d.date})`);
    if (coverage && (d.date < coverage.start || d.date > coverage.end))
      errs.push(`${label}[${i}].date ${d.date} is outside coverage ${coverage.start}..${coverage.end}`);
    prev = d.date;
  });
}

export function validateOverlay(file, { country, year } = {}) {
  const errs = [];
  if (!sameKeys(file, OVERLAY_KEYS)) return [`top-level keys must be exactly ${OVERLAY_KEYS.join(", ")}`];
  if (!COUNTRIES.includes(file.country)) errs.push(`country must be one of ${COUNTRIES.join(", ")}`);
  if (country !== undefined && file.country !== country) errs.push(`country ${file.country} does not match directory ${country}`);
  if (!Number.isInteger(file.year)) errs.push("year must be an integer");
  if (year !== undefined && file.year !== year) errs.push(`year ${file.year} does not match file name ${year}`);
  if (!STATUSES.includes(file.status)) errs.push(`status must be one of ${STATUSES.join(", ")}`);
  if (typeof file.scope !== "string" || !file.scope.trim()) errs.push("scope must be a non-empty string");
  const cov = file.coverage;
  let coverage = null;
  if (!sameKeys(cov, ["start", "end"]) || !isIsoDate(cov.start) || !isIsoDate(cov.end) || cov.start > cov.end)
    errs.push("coverage must be {start, end} ISO dates with start <= end");
  else if (cov.start < `${file.year}-01-01` || cov.end > `${file.year}-12-31`)
    errs.push(`coverage must lie inside calendar year ${file.year}`);
  else coverage = cov;
  if (!Array.isArray(file.sources) || file.sources.length === 0) errs.push("sources must list at least one source");
  else
    file.sources.forEach((s, i) => {
      if (!sameKeys(s, ["url", "title", "publisher", "published"])) return errs.push(`sources[${i}] keys must be exactly url, title, publisher, published`);
      if (!/^https:\/\/\S+$/.test(s.url)) errs.push(`sources[${i}].url must be an https URL`);
      if (!isIsoDate(s.published)) errs.push(`sources[${i}].published must be an ISO date`);
    });
  checkDays(errs, "holidays", file.holidays, coverage);
  checkDays(errs, "workdays", file.workdays, coverage);
  if (Array.isArray(file.holidays) && Array.isArray(file.workdays)) {
    const off = new Set(file.holidays.map((d) => d.date));
    for (const w of file.workdays) {
      if (off.has(w.date)) errs.push(`${w.date} is listed as both a holiday and a workday`);
      if (isIsoDate(w.date) && !isWeekend(w.date)) errs.push(`workday ${w.date} is not a weekend day; list only makeup workdays`);
    }
  }
  if (!Array.isArray(file.notes) || file.notes.some((n) => typeof n !== "string")) errs.push("notes must be an array of strings");
  return errs;
}

// Validates every published file under root. Returns [{file, error}].
export function validateRepo(root = ROOT) {
  const problems = [];
  const note = (path, list) => list.forEach((error) => problems.push({ file: path, error }));
  const cycles = [];
  for (const { path, year } of listCycleFiles(root)) {
    try {
      const file = readJson(path);
      note(path, validateCycles(file, { year }));
      cycles.push(file);
    } catch (err) {
      note(path, [err.message]);
    }
  }
  if (cycles.length === 0) note(`${root}/cycles`, ["no cycle files found"]);
  note(`${root}/cycles`, validateSequence(cycles));
  for (const { path, country, year } of listOverlayFiles(root)) {
    try {
      note(path, validateOverlay(readJson(path), { country, year }));
    } catch (err) {
      note(path, [err.message]);
    }
  }
  return problems;
}

export const describe = (path) => `${basename(dirname(path))}/${basename(path)}`;
