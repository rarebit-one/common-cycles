import { test } from "node:test";
import assert from "node:assert/strict";
import { loadOverlays } from "../lib/data.mjs";
import { buildIndex, classify, countRange, validateOverrides } from "../lib/count.mjs";

const index = buildIndex(loadOverlays());

test("benchmark: 2027-C1 working days", () => {
  const r = countRange(index, "2026-12-28", "2027-02-07");
  assert.equal(r.countries.SG.working, 29);
  assert.equal(r.countries.VN.working, 27);
  assert.equal(r.countries.CN.working, 29);
  assert.equal(r.shared.working, 27);
  for (const c of ["SG", "VN", "CN"]) assert.equal(r.countries[c].final, true);
  assert.equal(r.shared.final, true);
});

test("benchmark: the 2027 Q1 free week has no shared working day", () => {
  const r = countRange(index, "2027-02-08", "2027-02-14");
  assert.equal(r.shared.working, 0);
  assert.equal(r.shared.final, true);
});

test("a CN makeup Sunday is a CN working day but not a shared one", () => {
  assert.equal(classify(index, "CN", "2027-01-31").working, true);
  assert.equal(classify(index, "SG", "2027-01-31").working, false);
  assert.equal(countRange(index, "2027-01-31", "2027-01-31").shared.working, 0);
});

test("counts outside verified coverage are never final", () => {
  const r = countRange(index, "2026-12-14", "2026-12-31");
  for (const c of ["SG", "VN", "CN"]) {
    assert.equal(r.countries[c].final, false);
    assert.ok(r.countries[c].unverified.includes("2026-12-14"));
    assert.ok(!r.countries[c].unverified.includes("2026-12-28"));
  }
  assert.equal(r.shared.final, false);
});

test("a partial overlay makes counts not final", () => {
  const partial = loadOverlays().map((o) => (o.country === "SG" && o.year === 2027 ? { ...o, status: "partial" } : o));
  const r = countRange(buildIndex(partial), "2027-03-01", "2027-03-05", ["SG", "VN"]);
  assert.equal(r.countries.SG.final, false);
  assert.equal(r.countries.VN.final, true);
  assert.equal(r.shared.final, false);
});

test("private overrides change the count but not finality", () => {
  const overrides = [
    { country: "SG", date: "2027-01-04", kind: "off", name: "Office closure" },
    { country: "SG", date: "2026-12-12", kind: "work", name: "Weekend shift" },
  ];
  assert.deepEqual(validateOverrides({ overrides }), []);
  const withOverrides = buildIndex(loadOverlays(), overrides);
  assert.equal(countRange(withOverrides, "2026-12-28", "2027-02-07", ["SG"]).countries.SG.working, 28);
  const outside = countRange(withOverrides, "2026-12-12", "2026-12-12", ["SG"]);
  assert.equal(outside.countries.SG.working, 1);
  assert.equal(outside.countries.SG.final, false);
});

test("override validation", () => {
  assert.equal(validateOverrides({}).length, 1);
  const bad = validateOverrides({
    overrides: [
      { country: "XX", date: "2027-13-01", kind: "maybe", name: "" },
      { country: "SG", date: "2027-01-04", kind: "off", name: "a" },
      { country: "SG", date: "2027-01-04", kind: "work", name: "b" },
    ],
  });
  assert.equal(bad.length, 5);
});

test("Vietnam observes 27 July from 2027, reducing C5 overlap by one day", () => {
  const result = countRange(index, "2027-07-27", "2027-07-27");
  assert.equal(result.countries.VN.working, 0);
  assert.equal(result.shared.final, true);
  assert.equal(countRange(index, "2027-06-28", "2027-08-08").shared.working, 29);
});

test("repeated countries count once and the selection cannot be empty", () => {
  const day = "2027-03-01";
  assert.deepEqual(countRange(index, day, day, ["SG", "SG"]), countRange(index, day, day, ["SG"]));
  assert.throws(() => countRange(index, day, day, []), /at least one/);
});
