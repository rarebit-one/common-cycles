// The calendar rule: four 13-week quarters per year. Q1 to Q3 run 6 weeks + 1 free week +
// 6 weeks; Q4 runs 6 + 6 + 1. buildYear derives a year file from its starting Monday, and
// the validator compares the published files against it.
import { addDays, isoWeekday } from "./dates.mjs";

export const TIMEZONE = "Asia/Singapore";
export const QUARTERS = ["Q1", "Q2", "Q3", "Q4"];
export const ANCHORS = ["Chinese New Year", "Vesak / Hari Raya Haji", "National Day", "Christmas / year-end"];
export const CYCLE_DAYS = 42;
export const FREE_DAYS = 7;
export const QUARTER_DAYS = 91;
export const YEAR_DAYS = 4 * QUARTER_DAYS;

const LAYOUT = {
  Q1: ["cycle", "free", "cycle"],
  Q2: ["cycle", "free", "cycle"],
  Q3: ["cycle", "free", "cycle"],
  Q4: ["cycle", "cycle", "free"],
};

export function buildYear(year, start) {
  if (isoWeekday(start) !== 1) throw new RangeError(`year ${year} must start on a Monday, got ${start}`);
  const out = { year, timezone: TIMEZONE, quarters: {}, cycles: [], free_weeks: [] };
  let cursor = start;
  let n = 1;
  QUARTERS.forEach((quarter, q) => {
    const qStart = cursor;
    for (const block of LAYOUT[quarter]) {
      const days = block === "cycle" ? CYCLE_DAYS : FREE_DAYS;
      const end = addDays(cursor, days - 1);
      if (block === "cycle") out.cycles.push({ id: `${year}-C${n++}`, quarter, start: cursor, end });
      else out.free_weeks.push({ quarter, start: cursor, end, anchor: ANCHORS[q] });
      cursor = addDays(end, 1);
    }
    out.quarters[quarter] = { start: qStart, end: addDays(cursor, -1) };
  });
  return out;
}

export function yearEnd(file) {
  return file.quarters.Q4.end;
}
