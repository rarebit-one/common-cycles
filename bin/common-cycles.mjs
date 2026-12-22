#!/usr/bin/env node
// Offline command-line tool for the published cycle and holiday files. No network, no
// dependencies.
import { existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { parseArgs } from "node:util";
import { COUNTRIES, ROOT, loadOverlays, loadYear, loadCycles, readJson } from "../lib/data.mjs";
import { validateRepo, describe } from "../lib/validate.mjs";
import { buildIndex, countRange, loadOverrides } from "../lib/count.mjs";
import { cycleEvents, overlayEvents, toIcs } from "../lib/ics.mjs";
import { distFiles } from "../lib/dist.mjs";
import { planRange, validatePlanning } from "../lib/planning.mjs";

const USAGE = `Usage: common-cycles <command> [options]

Commands:
  validate                         Check every published file against the contract and rule.
  export json --year Y             Print the cycle file for year Y as JSON.
  export ics --year Y [--holidays] Print year Y as an iCalendar file; --holidays adds
                                   the SG, VN and CN overlays for that year.
  count (--cycle ID | --from D --to D)
        [--countries SG,VN,CN] [--overrides FILE]...
                                   Count working days per country and shared by all.
  build-dist                       Regenerate the downloadable calendars in dist/.
  plan --file F --from D --to D    List events in planning file F that overlap the range
                                   or have a readiness deadline inside it.

Private overrides: any *.json or *.yaml file under local/ is read automatically, plus
each --overrides FILE. Planning files there are skipped. local/ is git-ignored; keep
private dates there.
`;

const fail = (message) => {
  process.stderr.write(`common-cycles: ${message}\n`);
  process.exit(2);
};

// Planning files may also sit in local/; they are not overrides, so the scan skips them.
const isPlanningFile = (doc) => doc && typeof doc === "object" && "events" in doc && !("overrides" in doc);

function localOverrideFiles() {
  const dir = join(ROOT, "local");
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => /\.(json|yaml)$/.test(f))
    .sort()
    .map((f) => join(dir, f))
    .filter((path) => !isPlanningFile(readJson(path)));
}

function cmdValidate() {
  const problems = validateRepo();
  for (const p of problems) process.stderr.write(`${describe(p.file)}: ${p.error}\n`);
  if (problems.length) process.exit(1);
  process.stdout.write("All files valid.\n");
}

function yearArg(values) {
  const year = Number(values.year);
  if (!Number.isInteger(year)) fail("--year is required");
  return year;
}

function cmdExport(format, values) {
  const year = yearArg(values);
  const file = loadYear(year);
  if (format === "json") return process.stdout.write(`${JSON.stringify(file, null, 2)}\n`);
  if (format !== "ics") fail(`unknown export format ${format ?? "(none)"}`);
  const events = cycleEvents(file);
  if (values.holidays) for (const o of loadOverlays().filter((o) => o.year === year)) events.push(...overlayEvents(o));
  const stamp = values.stamp ?? new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
  process.stdout.write(toIcs(events, { stamp, name: `Common Cycles ${year}` }));
}

function cmdCount(values) {
  const countries = (values.countries ?? COUNTRIES.join(",")).split(",").map((c) => c.trim().toUpperCase());
  for (const c of countries) if (!COUNTRIES.includes(c)) fail(`unknown country ${c}`);
  let start = values.from;
  let end = values.to;
  if (values.cycle) {
    const cycle = loadCycles()
      .flatMap((f) => f.cycles)
      .find((c) => c.id === values.cycle);
    if (!cycle) fail(`no cycle ${values.cycle}`);
    ({ start, end } = cycle);
  } else if (!start || !end) fail("pass --cycle, or both --from and --to");
  const overrides = loadOverrides([...localOverrideFiles(), ...(values.overrides ?? [])]);
  const result = countRange(buildIndex(loadOverlays(), overrides), start, end, countries);
  if (values.json) return process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  const tag = (r) => (r.final ? "final" : "NOT FINAL: dates outside verified coverage");
  const days = (n) => `${n} working day${n === 1 ? "" : "s"}`;
  process.stdout.write(`${values.cycle ?? "Range"} ${start} to ${end}${overrides.length ? " (with private overrides)" : ""}\n`);
  for (const c of Object.keys(result.countries)) process.stdout.write(`  ${c}: ${days(result.countries[c].working)} (${tag(result.countries[c])})\n`);
  process.stdout.write(`  Shared: ${days(result.shared.working)} (${tag(result.shared)})\n`);
}

function cmdPlan(values) {
  if (!values.file || !values.from || !values.to) fail("plan needs --file, --from and --to");
  const doc = readJson(values.file);
  const errs = validatePlanning(doc);
  if (errs.length) fail(`${values.file}: ${errs.join("; ")}`);
  const plan = planRange(doc, values.from, values.to);
  if (values.json) return process.stdout.write(`${JSON.stringify(plan, null, 2)}\n`);
  for (const r of plan) {
    process.stdout.write(`${r.start} to ${r.end} ${r.event.name} (${r.event.confidence}${r.overlaps ? "" : ", outside range"})\n`);
    for (const m of r.milestones) process.stdout.write(`  ${m.due} ${m.team}: ${m.action} (${m.lead_days} days before)\n`);
  }
}

function cmdBuildDist() {
  for (const { path, content } of distFiles()) {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
    process.stdout.write(`wrote ${relative(ROOT, path)}\n`);
  }
}

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    year: { type: "string" },
    holidays: { type: "boolean" },
    stamp: { type: "string" },
    cycle: { type: "string" },
    from: { type: "string" },
    to: { type: "string" },
    countries: { type: "string" },
    overrides: { type: "string", multiple: true },
    file: { type: "string" },
    json: { type: "boolean" },
    help: { type: "boolean", short: "h" },
  },
});

const [command, sub] = positionals;
try {
  if (values.help || !command) process.stdout.write(USAGE);
  else if (command === "validate") cmdValidate();
  else if (command === "export") cmdExport(sub, values);
  else if (command === "count") cmdCount(values);
  else if (command === "build-dist") cmdBuildDist();
  else if (command === "plan") cmdPlan(values);
  else fail(`unknown command ${command}\n${USAGE}`);
} catch (err) {
  fail(err.message);
}
