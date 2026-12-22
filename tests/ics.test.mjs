import { test } from "node:test";
import assert from "node:assert/strict";
import { loadOverlays, loadYear } from "../lib/data.mjs";
import { cycleEvents, escapeText, fold, overlayEvents, toIcs } from "../lib/ics.mjs";

const STAMP = "20270101T000000Z";

test("ics: cycles and free weeks become all-day events with exclusive DTEND", () => {
  const ics = toIcs(cycleEvents(loadYear(2027)), { stamp: STAMP });
  assert.ok(ics.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n"));
  assert.ok(ics.endsWith("END:VCALENDAR\r\n"));
  assert.ok(!/[^\r]\n/.test(ics), "every line ends in CRLF");
  assert.equal(ics.match(/BEGIN:VEVENT/g).length, 12);
  assert.match(ics, /UID:2027-C1@common-cycles\r\nDTSTAMP:20270101T000000Z\r\nDTSTART;VALUE=DATE:20261228\r\nDTEND;VALUE=DATE:20270208\r\n/);
  assert.match(ics, /UID:2027-Q1-free@common-cycles\r\nDTSTAMP:\S+\r\nDTSTART;VALUE=DATE:20270208\r\nDTEND;VALUE=DATE:20270215\r\n/);
});

test("ics: output is reproducible for a fixed stamp", () => {
  const events = cycleEvents(loadYear(2027));
  assert.equal(toIcs(events, { stamp: STAMP }), toIcs(events, { stamp: STAMP }));
  assert.throws(() => toIcs(events, {}), /stamp/);
});

test("ics: overlay events have unique UIDs", () => {
  const events = loadOverlays()
    .filter((o) => o.year === 2027)
    .flatMap(overlayEvents);
  const uids = events.map((e) => e.uid);
  assert.equal(new Set(uids).size, uids.length);
  assert.ok(uids.includes("CN-2027-01-31-workday@common-cycles"));
});

test("ics: text escaping and line folding", () => {
  assert.equal(escapeText("a,b;c\\d\ne"), "a\\,b\\;c\\\\d\\ne");
  const long = `SUMMARY:${"Tết Nguyên Đán ".repeat(10)}`;
  const folded = fold(long);
  for (const line of folded.split("\r\n")) assert.ok(Buffer.byteLength(line, "utf8") <= 75);
  assert.equal(folded.replaceAll("\r\n ", ""), long);
});
