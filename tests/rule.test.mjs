import { test } from "node:test";
import assert from "node:assert/strict";
import { buildYear, YEAR_DAYS } from "../lib/rule.mjs";
import { addDays, isIsoDate, isoWeekday, spanDays } from "../lib/dates.mjs";

test("dates: ISO parsing rejects impossible days", () => {
  assert.ok(isIsoDate("2027-02-28"));
  assert.ok(!isIsoDate("2027-02-29"));
  assert.ok(!isIsoDate("2027-2-1"));
  assert.equal(isoWeekday("2026-12-28"), 1);
  assert.equal(isoWeekday("2027-01-31"), 7);
  assert.equal(spanDays("2026-12-28", "2027-02-07"), 42);
});

test("rule: a year must start on a Monday", () => {
  assert.throws(() => buildYear(2027, "2026-12-27"), /Monday/);
});

test("rule: 2027 layout", () => {
  const y = buildYear(2027, "2026-12-28");
  assert.equal(y.cycles.length, 8);
  assert.equal(y.free_weeks.length, 4);
  assert.equal(spanDays(y.quarters.Q1.start, y.quarters.Q4.end), YEAR_DAYS);
  assert.deepEqual(y.cycles[0], { id: "2027-C1", quarter: "Q1", start: "2026-12-28", end: "2027-02-07" });
  assert.deepEqual(
    y.free_weeks.map((f) => [f.start, f.end, f.anchor]),
    [
      ["2027-02-08", "2027-02-14", "Chinese New Year"],
      ["2027-05-10", "2027-05-16", "Vesak / Hari Raya Haji"],
      ["2027-08-09", "2027-08-15", "National Day"],
      ["2027-12-20", "2027-12-26", "Christmas / year-end"],
    ],
  );
  assert.deepEqual(y.cycles[7], { id: "2027-C8", quarter: "Q4", start: "2027-11-08", end: "2027-12-19" });
});

test("rule: every block is contiguous and starts on a Monday", () => {
  for (const [year, start] of [
    [2026, "2025-12-29"],
    [2027, "2026-12-28"],
  ]) {
    const y = buildYear(year, start);
    const blocks = [...y.cycles, ...y.free_weeks].sort((a, b) => (a.start < b.start ? -1 : 1));
    let cursor = start;
    for (const b of blocks) {
      assert.equal(b.start, cursor);
      assert.equal(isoWeekday(b.start), 1);
      assert.equal(isoWeekday(b.end), 7);
      cursor = addDays(b.end, 1);
    }
    assert.equal(addDays(cursor, -1), y.quarters.Q4.end);
  }
});
