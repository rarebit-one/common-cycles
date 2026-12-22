import { test } from "node:test";
import assert from "node:assert/strict";
import { buildYear } from "../lib/rule.mjs";
import { loadOverlays, loadYear } from "../lib/data.mjs";
import { validateCycles, validateOverlay, validateRepo, validateSequence } from "../lib/validate.mjs";

const clone = (v) => structuredClone(v);

test("published files are valid", () => {
  assert.deepEqual(validateRepo(), []);
});

test("published cycle files match the rule exactly", () => {
  assert.deepEqual(loadYear(2026), buildYear(2026, "2025-12-29"));
  assert.deepEqual(loadYear(2027), buildYear(2027, "2026-12-28"));
});

test("2027 starts the day after 2026 ends", () => {
  assert.equal(loadYear(2026).quarters.Q4.end, "2026-12-27");
  assert.equal(loadYear(2027).quarters.Q1.start, "2026-12-28");
});

test("every 2027 overlay is verified for the whole year", () => {
  const overlays = loadOverlays().filter((o) => o.year === 2027);
  assert.deepEqual(overlays.map((o) => o.country).sort(), ["CN", "SG", "VN"]);
  for (const o of overlays) {
    assert.equal(o.status, "verified");
    assert.deepEqual(o.coverage, { start: "2027-01-01", end: "2027-12-31" });
  }
});

test("late December 2026 is covered for 2027-C1 in every country", () => {
  for (const o of loadOverlays().filter((o) => o.year === 2026)) {
    assert.ok(o.coverage.start <= "2026-12-28", `${o.country} 2026 coverage starts too late`);
    assert.equal(o.coverage.end, "2026-12-31");
  }
});

test("CN 2027 lists the five makeup workdays", () => {
  const cn = loadOverlays().find((o) => o.country === "CN" && o.year === 2027);
  assert.deepEqual(
    cn.workdays.map((d) => d.date),
    ["2027-01-31", "2027-02-14", "2027-05-08", "2027-09-26", "2027-10-09"],
  );
});

test("validator: catches a moved cycle", () => {
  const y = clone(loadYear(2027));
  y.cycles[1].start = "2027-02-16";
  assert.match(validateCycles(y, { year: 2027 }).join("\n"), /cycles\[1\]\.start/);
});

test("validator: catches a wrong timezone, year and extra keys", () => {
  const y = clone(loadYear(2027));
  y.timezone = "UTC";
  const errs = validateCycles(y, { year: 2028 }).join("\n");
  assert.match(errs, /timezone must be Asia\/Singapore/);
  assert.match(errs, /year 2027 does not match file name 2028/);
  assert.match(validateCycles({ ...y, extra: 1 }).join("\n"), /top-level keys/);
});

test("validator: catches a gap between years", () => {
  const a = loadYear(2026);
  const b = clone(loadYear(2027));
  b.quarters.Q1.start = "2027-01-04";
  assert.equal(validateSequence([a, b]).length, 1);
});

test("validator: catches overlay mistakes", () => {
  const base = loadOverlays().find((o) => o.country === "CN" && o.year === 2027);
  const unsorted = clone(base);
  unsorted.holidays.reverse();
  assert.match(validateOverlay(unsorted).join("\n"), /sorted/);

  const both = clone(base);
  both.holidays.push({ date: "2027-12-31", name: "x" });
  both.workdays.push({ date: "2027-12-31", name: "x" });
  assert.match(validateOverlay(both).join("\n"), /both a holiday and a workday/);
  assert.match(validateOverlay(both).join("\n"), /not a weekend day/);

  const outside = clone(base);
  outside.coverage = { start: "2027-01-01", end: "2027-06-30" };
  assert.match(validateOverlay(outside).join("\n"), /outside coverage/);

  const status = clone(base);
  status.status = "final";
  assert.match(validateOverlay(status).join("\n"), /status/);

  const source = clone(base);
  source.sources = [];
  assert.match(validateOverlay(source).join("\n"), /at least one source/);
});
