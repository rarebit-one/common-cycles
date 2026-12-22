import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const CLI = fileURLToPath(new URL("../bin/common-cycles.mjs", import.meta.url));
const run = (...args) => execFileSync(process.execPath, [CLI, ...args], { encoding: "utf8" });

test("cli: validate", () => {
  assert.match(run("validate"), /All files valid/);
});

test("cli: count a cycle", () => {
  const out = JSON.parse(run("count", "--cycle", "2027-C1", "--json"));
  assert.equal(out.shared.working, 27);
  assert.equal(out.shared.final, true);
});

test("cli: export json round-trips the cycle file", () => {
  assert.equal(JSON.parse(run("export", "json", "--year", "2027")).cycles[0].id, "2027-C1");
});

test("cli: export ics with holidays", () => {
  const ics = run("export", "ics", "--year", "2027", "--holidays", "--stamp", "20270101T000000Z");
  assert.match(ics, /SUMMARY:SG: National Day/);
  assert.match(ics, /\(makeup workday\)/);
});

test("cli: overrides file", () => {
  const dir = mkdtempSync(join(tmpdir(), "common-cycles-"));
  try {
    const file = join(dir, "overrides.json");
    writeFileSync(file, JSON.stringify({ overrides: [{ country: "SG", date: "2027-01-04", kind: "off", name: "Closure" }] }));
    const out = JSON.parse(run("count", "--cycle", "2027-C1", "--countries", "SG", "--overrides", file, "--json"));
    assert.equal(out.countries.SG.working, 28);
  } finally {
    rmSync(dir, { recursive: true });
  }
});

test("cli: bad input exits non-zero", () => {
  const r = spawnSync(process.execPath, [CLI, "count", "--cycle", "2099-C1"], { encoding: "utf8" });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /no cycle 2099-C1/);
});

test("cli: display each country once after normalizing case", () => {
  const out = run("count", "--cycle", "2027-C1", "--countries", "SG,sg");
  assert.equal(out, run("count", "--cycle", "2027-C1", "--countries", "SG"));
});

test("cli: plan lists events and deadlines from an explicit file", () => {
  const dir = mkdtempSync(join(tmpdir(), "common-cycles-"));
  try {
    const file = join(dir, "events.json");
    const event = {
      id: "example-fair",
      name: "Example Trade Fair",
      type: "fair",
      source_markets: ["IN"],
      destinations: ["SG"],
      window: { start: "2027-03-10", end: "2027-03-12" },
      confidence: "hypothesis",
      sources: [],
      readiness: [{ team: "ops", action: "Confirm staffing", lead_days: 30 }],
      notes: "",
      recurrence: "once",
    };
    writeFileSync(file, JSON.stringify({ version: 1, events: [event] }));
    const out = run("plan", "--file", file, "--from", "2027-02-01", "--to", "2027-02-28");
    assert.match(out, /2027-03-10 to 2027-03-12 Example Trade Fair \(hypothesis, outside range\)/);
    assert.match(out, /2027-02-08 ops: Confirm staffing \(30 days before\)/);
    const json = JSON.parse(run("plan", "--file", file, "--from", "2027-03-01", "--to", "2027-03-31", "--json"));
    assert.equal(json[0].overlaps, true);
    writeFileSync(file, JSON.stringify({ version: 1, events: [event, event] }));
    const r = spawnSync(process.execPath, [CLI, "plan", "--file", file, "--from", "2027-03-01", "--to", "2027-03-31"], { encoding: "utf8" });
    assert.equal(r.status, 2);
    assert.match(r.stderr, /id repeats example-fair/);
  } finally {
    rmSync(dir, { recursive: true });
  }
});

test("cli: count still works with planning files in local/", () => {
  // Run a copy of the tool so the test never touches this checkout's local/.
  const dir = mkdtempSync(join(tmpdir(), "common-cycles-"));
  try {
    const repo = fileURLToPath(new URL("..", import.meta.url));
    for (const d of ["bin", "lib", "cycles", "holidays"]) cpSync(join(repo, d), join(dir, d), { recursive: true });
    mkdirSync(join(dir, "local", "planning"), { recursive: true });
    const planning = JSON.stringify({ version: 1, events: [] });
    writeFileSync(join(dir, "local", "events.json"), planning);
    writeFileSync(join(dir, "local", "planning", "events.json"), planning);
    writeFileSync(join(dir, "local", "closure.json"), JSON.stringify({ overrides: [{ country: "SG", date: "2027-01-04", kind: "off", name: "Closure" }] }));
    const copy = join(dir, "bin", "common-cycles.mjs");
    const out = JSON.parse(execFileSync(process.execPath, [copy, "count", "--cycle", "2027-C1", "--countries", "SG", "--json"], { encoding: "utf8" }));
    assert.equal(out.countries.SG.working, 28);
  } finally {
    rmSync(dir, { recursive: true });
  }
});
