import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { basename } from "node:path";
import { distFiles, DIST_STAMP } from "../lib/dist.mjs";

const files = distFiles();

test("dist: committed calendars match a fresh build", () => {
  assert.deepEqual(files.map((f) => basename(f.path)), ["common-cycles-2027.ics", "common-cycles-2027-with-holidays.ics"]);
  for (const { path, content } of files) {
    assert.ok(existsSync(path), `${basename(path)} is missing; run: node bin/common-cycles.mjs build-dist`);
    assert.equal(readFileSync(path, "utf8"), content, `${basename(path)} is stale; run: node bin/common-cycles.mjs build-dist`);
  }
});

test("dist: builds are deterministic", () => {
  assert.deepEqual(distFiles(), files);
  for (const { content } of files) assert.deepEqual([...new Set(content.match(/DTSTAMP:\S+/g))], [`DTSTAMP:${DIST_STAMP}`]);
});

test("dist: cycles-only and combined contents", () => {
  const [cycles, combined] = files.map((f) => f.content);
  assert.equal(cycles.match(/BEGIN:VEVENT/g).length, 12);
  assert.doesNotMatch(cycles, /holiday|workday/i);
  assert.match(combined, /UID:SG-2027-08-09-holiday@common-cycles/);
  assert.match(combined, /UID:VN-2027-02-04-holiday@common-cycles/);
  assert.match(combined, /UID:CN-2027-01-31-workday@common-cycles/);
  assert.doesNotMatch(combined, /override/i);
});
