// iCalendar (RFC 5545) export. Every event is an all-day event: DTEND is the day after the
// last day, lines end in CRLF and long lines fold at 75 octets.
import { addDays } from "./dates.mjs";

const PRODID = "-//common-cycles//Common Cycles//EN";

const icsDate = (iso) => iso.replaceAll("-", "");

export function escapeText(text) {
  return String(text).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

// Folds a content line so that no line exceeds 75 octets, never splitting a UTF-8 sequence.
export function fold(line) {
  const out = [];
  let current = "";
  let octets = 0;
  for (const ch of line) {
    const size = Buffer.byteLength(ch, "utf8");
    const limit = out.length === 0 ? 75 : 74; // continuation lines start with a space
    if (octets + size > limit) {
      out.push(current);
      current = "";
      octets = 0;
    }
    current += ch;
    octets += size;
  }
  out.push(current);
  return out.join("\r\n ");
}

function event({ uid, start, end, summary, description, categories }, stamp) {
  const lines = [
    "BEGIN:VEVENT",
    `UID:${uid}`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${icsDate(start)}`,
    `DTEND;VALUE=DATE:${icsDate(addDays(end, 1))}`,
    `SUMMARY:${escapeText(summary)}`,
  ];
  if (description) lines.push(`DESCRIPTION:${escapeText(description)}`);
  if (categories) lines.push(`CATEGORIES:${escapeText(categories)}`);
  lines.push("TRANSP:TRANSPARENT", "END:VEVENT");
  return lines;
}

export function cycleEvents(yearFile) {
  const cycles = yearFile.cycles.map((c) => ({
    uid: `${c.id}@common-cycles`,
    start: c.start,
    end: c.end,
    summary: `Cycle ${c.id}`,
    description: `${c.quarter} six-week cycle, ${c.start} to ${c.end}`,
    categories: "Cycle",
  }));
  const free = yearFile.free_weeks.map((f) => ({
    uid: `${yearFile.year}-${f.quarter}-free@common-cycles`,
    start: f.start,
    end: f.end,
    summary: `Free week ${yearFile.year} ${f.quarter} (${f.anchor})`,
    description: `${f.quarter} free week, ${f.start} to ${f.end}`,
    categories: "Free week",
  }));
  return [...cycles, ...free].sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0));
}

export function overlayEvents(overlay) {
  const days = [
    ...overlay.holidays.map((d) => ({ ...d, kind: "Holiday" })),
    ...overlay.workdays.map((d) => ({ ...d, kind: "Makeup workday" })),
  ].sort((a, b) => (a.date < b.date ? -1 : 1));
  return days.map((d) => ({
    uid: `${overlay.country}-${d.date}-${d.kind === "Holiday" ? "holiday" : "workday"}@common-cycles`,
    start: d.date,
    end: d.date,
    summary: `${overlay.country}: ${d.name}${d.kind === "Holiday" ? "" : " (makeup workday)"}`,
    description: `${d.kind} in ${overlay.scope}. Status: ${overlay.status}.`,
    categories: `${overlay.country} ${d.kind.toLowerCase()}`,
  }));
}

// stamp is a UTC timestamp such as 20270101T000000Z. Callers pass it in so that output is
// reproducible.
export function toIcs(events, { stamp, name = "Common Cycles" } = {}) {
  if (!/^\d{8}T\d{6}Z$/.test(stamp ?? "")) throw new TypeError("stamp must look like 20270101T000000Z");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    `PRODID:${PRODID}`,
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeText(name)}`,
    ...events.flatMap((e) => event(e, stamp)),
    "END:VCALENDAR",
  ];
  return lines.map(fold).join("\r\n") + "\r\n";
}
