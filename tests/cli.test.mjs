import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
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
