import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { planRange, validatePlanning } from "../lib/planning.mjs";

const event = (over = {}) => ({
  id: "example-fair",
  name: "Example Trade Fair",
  type: "fair",
  source_markets: ["IN"],
  destinations: ["SG"],
  window: { start: "2027-03-10", end: "2027-03-12" },
  confidence: "supported",
  sources: [{ url: "https://example.com/fair", title: "Example fair dates", checked: "2026-12-01" }],
  readiness: [
    { team: "ops", action: "Confirm staffing", lead_days: 30 },
    { team: "marketing", action: "Publish campaign", lead_days: 14 },
  ],
  notes: "",
  recurrence: "once",
  ...over,
});
const doc = (...events) => ({ version: 1, events });

test("planning: a valid document has no errors", () => {
  assert.deepEqual(validatePlanning(doc(event())), []);
  assert.deepEqual(validatePlanning(doc()), []);
});

test("planning: top-level shape and version", () => {
  assert.deepEqual(validatePlanning(null), ["top-level keys must be exactly version, events"]);
  assert.deepEqual(validatePlanning({ version: 1, events: [], extra: 1 }), ["top-level keys must be exactly version, events"]);
  assert.deepEqual(validatePlanning({ version: 2, events: [] }), ["version must be 1"]);
  assert.match(validatePlanning({ version: 1, events: {} }).join(), /events must be an array/);
});

test("planning: duplicate ids", () => {
  const errs = validatePlanning(doc(event(), event({ name: "Other" })));
  assert.deepEqual(errs, ["events[1].id repeats example-fair"]);
});

test("planning: invalid dates", () => {
  for (const window of [
    { start: "2027-02-30", end: "2027-03-01" },
    { start: "2027-3-10", end: "2027-03-12" },
    { start: "2027-03-10", end: "20270312" },
  ])
    assert.match(validatePlanning(doc(event({ window }))).join(), /window start and end must be ISO dates/);
  assert.match(validatePlanning(doc(event({ window: { start: "2027-03-12", end: "2027-03-10" } }))).join(), /ends before it starts/);
  const sources = [{ url: "https://example.com", title: "x", checked: "2026-13-01" }];
  assert.match(validatePlanning(doc(event({ sources }))).join(), /checked must be an ISO date/);
});

test("planning: field rules", () => {
  const bad = event({
    id: " ",
    source_markets: ["in"],
    destinations: [],
    confidence: "likely",
    recurrence: "weekly",
    notes: null,
    sources: [{ url: "http://example.com", title: "x", checked: "2026-12-01" }],
    readiness: [{ team: "ops", action: "x", lead_days: 1.5 }, { team: "ops", action: "x", lead_days: -1 }],
  });
  const errs = validatePlanning(doc(bad)).join("\n");
  for (const pattern of [
    /id must be a non-empty string/,
    /source_markets\[0\] must be a two-letter uppercase code/,
    /destinations must be a non-empty array/,
    /confidence must be one of/,
    /recurrence must be one of/,
    /notes must be a string/,
    /url must be an https URL/,
    /readiness\[0\]\.lead_days must be an integer/,
    /readiness\[1\]\.lead_days must be an integer/,
  ])
    assert.match(errs, pattern);
  assert.match(validatePlanning(doc({ ...event(), extra: 1 })).join(), /keys must be exactly/);
});

test("planning: annual windows cannot fall on 29 February or exceed a year", () => {
  const leap = event({ recurrence: "annual", window: { start: "2028-02-29", end: "2028-03-01" } });
  assert.match(validatePlanning(doc(leap)).join(), /29 February/);
  assert.deepEqual(validatePlanning(doc({ ...leap, recurrence: "once" })), []);
  const long = event({ recurrence: "annual", window: { start: "2027-01-01", end: "2028-01-01" } });
  assert.match(validatePlanning(doc(long)).join(), /longer than a year/);
});

test("planning: lead arithmetic subtracts calendar days from the start", () => {
  const [r] = planRange(doc(event()), "2027-03-10", "2027-03-10");
  assert.equal(r.overlaps, true);
  assert.deepEqual(
    r.milestones.map((m) => m.due),
    ["2027-02-08", "2027-02-24"],
  );
  const across = event({ window: { start: "2027-01-05", end: "2027-01-05" }, readiness: [{ team: "ops", action: "x", lead_days: 10 }, { team: "ops", action: "y", lead_days: 0 }] });
  assert.deepEqual(
    planRange(doc(across), "2027-01-05", "2027-01-05")[0].milestones.map((m) => m.due),
    ["2026-12-26", "2027-01-05"],
  );
  const leap = event({ window: { start: "2028-03-01", end: "2028-03-01" }, readiness: [{ team: "ops", action: "x", lead_days: 1 }] });
  assert.equal(planRange(doc(leap), "2028-03-01", "2028-03-01")[0].milestones[0].due, "2028-02-29");
});

test("planning: results keep the original event and all milestones", () => {
  const e = event();
  const [r] = planRange(doc(e), "2027-02-08", "2027-02-08");
  assert.equal(r.event, e);
  assert.equal(r.start, "2027-03-10");
  assert.equal(r.end, "2027-03-12");
  assert.equal(r.milestones.length, 2);
  assert.deepEqual(r.milestones[0], { team: "ops", action: "Confirm staffing", lead_days: 30, due: "2027-02-08" });
});

test("planning: range boundaries are inclusive", () => {
  const d = doc(event());
  assert.equal(planRange(d, "2027-03-12", "2027-03-20")[0].overlaps, true);
  assert.equal(planRange(d, "2027-03-01", "2027-03-10")[0].overlaps, true);
  assert.deepEqual(planRange(d, "2027-03-13", "2027-03-20"), []);
  // A deadline on either end of the range counts; a day either side does not.
  assert.equal(planRange(d, "2027-02-24", "2027-03-01").length, 1);
  assert.equal(planRange(d, "2027-02-01", "2027-02-08").length, 1);
  assert.deepEqual(planRange(d, "2027-02-09", "2027-02-23"), []);
  assert.deepEqual(planRange(d, "2027-01-01", "2027-02-07"), []);
});

test("planning: a future event with a deadline in range is included without overlapping", () => {
  const [r] = planRange(doc(event()), "2027-02-01", "2027-02-28");
  assert.equal(r.overlaps, false);
  assert.equal(r.start, "2027-03-10");
});

test("planning: cross-year windows", () => {
  const e = event({ id: "year-end", window: { start: "2026-12-28", end: "2027-01-03" }, readiness: [] });
  assert.equal(planRange(doc(e), "2027-01-03", "2027-01-31")[0].overlaps, true);
  assert.deepEqual(planRange(doc(e), "2027-01-04", "2027-01-31"), []);
  const annual = { ...e, recurrence: "annual" };
  const got = planRange(doc(annual), "2027-12-31", "2028-01-01");
  assert.deepEqual(
    got.map((r) => [r.start, r.end]),
    [["2027-12-28", "2028-01-03"]],
  );
  assert.deepEqual(
    planRange(doc(annual), "2027-01-01", "2027-01-01").map((r) => r.start),
    ["2026-12-28"],
  );
});

test("planning: annual recurrence repeats month and day, never before the first window", () => {
  const e = event({ recurrence: "annual", readiness: [{ team: "ops", action: "x", lead_days: 400 }] });
  const got = planRange(doc(e), "2028-01-01", "2029-12-31");
  // 2028 and 2029 overlap; 2030 and 2031 have deadlines inside the range (400 days earlier).
  assert.deepEqual(
    got.map((r) => [r.start, r.overlaps]),
    [
      ["2028-03-10", true],
      ["2029-03-10", true],
      ["2030-03-10", false],
    ],
  );
  assert.equal(got[2].milestones[0].due, "2029-02-03");
  assert.deepEqual(planRange(doc(e), "2020-01-01", "2025-01-01"), []);
  assert.deepEqual(
    planRange(doc({ ...e, recurrence: "once" }), "2028-01-01", "2029-12-31"),
    [],
  );
});

test("planning: results are sorted by start then id", () => {
  const a = event({ id: "b", window: { start: "2027-03-01", end: "2027-03-01" } });
  const b = event({ id: "a", window: { start: "2027-03-01", end: "2027-03-02" } });
  const c = event({ id: "c", window: { start: "2027-02-01", end: "2027-02-01" } });
  assert.deepEqual(
    planRange(doc(a, b, c), "2027-01-01", "2027-12-31").map((r) => r.event.id),
    ["c", "a", "b"],
  );
});

test("planning: planRange rejects invalid input", () => {
  assert.throws(() => planRange(doc(event(), event()), "2027-01-01", "2027-12-31"), /invalid planning document/);
  assert.throws(() => planRange(doc(event()), "2027-02-30", "2027-03-01"), /ISO dates/);
  assert.throws(() => planRange(doc(event()), "2027-03-02", "2027-03-01"), /before from/);
});

test("planning: the schema lists the same event keys as the validator", () => {
  const schema = JSON.parse(readFileSync(new URL("../schemas/planning.schema.json", import.meta.url), "utf8"));
  const item = schema.properties.events.items;
  assert.deepEqual([...item.required].sort(), Object.keys(event()).sort());
  assert.deepEqual(Object.keys(item.properties).sort(), Object.keys(event()).sort());
  assert.deepEqual(item.properties.confidence.enum, ["hypothesis", "supported", "confirmed"]);
  assert.deepEqual(item.properties.recurrence.enum, ["once", "annual"]);
});
