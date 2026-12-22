# Common Cycles

A shared six-week planning calendar, with public-holiday overlays for Singapore, Vietnam and mainland China.

Every data file is JSON-compatible YAML. It parses as YAML, and also as plain JSON, so you need no YAML library to read it.

## Download

Calendar files for any calendar app (iCalendar, RFC 5545). Subscribe to the URL, or download and import the file:

- [2027 cycles and free weeks](https://raw.githubusercontent.com/rarebit-one/common-cycles/main/dist/common-cycles-2027.ics) (`dist/common-cycles-2027.ics`)
- [2027 cycles with SG, VN and CN holidays and makeup workdays](https://raw.githubusercontent.com/rarebit-one/common-cycles/main/dist/common-cycles-2027-with-holidays.ics) (`dist/common-cycles-2027-with-holidays.ics`)

These files are built only from the published files in this repo; private overrides never reach them. Events have stable IDs. Subscribe for updates where supported. Importing a file twice can create duplicates in some apps.

## Calendar rule

- Each year has four consecutive 13-week quarters that start on a Monday. The 2026 year starts on Monday 2025-12-29, and the 2027 year starts on Monday 2026-12-28.
- Q1, Q2 and Q3 each run: six-week cycle, one free week, six-week cycle.
- Q4 runs: six-week cycle, six-week cycle, one free week.
- In order, the free weeks sit near Chinese New Year, Vesak / Hari Raya Haji, National Day and Christmas / year-end. The dates follow the rule and do not move to match a holiday.

## Contract

### `cycles/{year}.yaml`

```json
{
  "year": 2027,
  "timezone": "Asia/Singapore",
  "quarters": { "Q1": { "start": "2026-12-28", "end": "2027-03-28" } },
  "cycles": [{ "id": "2027-C1", "quarter": "Q1", "start": "2026-12-28", "end": "2027-02-07" }],
  "free_weeks": [{ "quarter": "Q1", "start": "2027-02-08", "end": "2027-02-14", "anchor": "Chinese New Year" }]
}
```

- All dates are ISO `YYYY-MM-DD`, and `start` and `end` are inclusive.
- `quarters` lists Q1 to Q4. `cycles` holds eight entries, C1 to C8, in date order. `free_weeks` holds four.
- A year's dates can start in the previous calendar year. For example, 2027-C1 begins on 2026-12-28.

### `holidays/{SG,VN,CN}/{year}.yaml`

```json
{
  "country": "SG",
  "year": 2027,
  "status": "verified",
  "scope": "Gazetted public holidays (Ministry of Manpower)",
  "coverage": { "start": "2027-01-01", "end": "2027-12-31" },
  "sources": [{ "url": "https://…", "title": "…", "publisher": "…", "published": "2026-06-18" }],
  "holidays": [{ "date": "2027-01-01", "name": "New Year's Day" }],
  "workdays": [],
  "notes": []
}
```

- Each overlay stands alone. Countries are never merged.
- `holidays` lists the published days off. `workdays` lists any published makeup working days that fall on a weekend; mainland China and Vietnam use these.
- `coverage` is the date range the overlay vouches for. Outside that range the overlay says nothing. If a count touches days outside coverage, the count is not final.
- `status` is one of these values:
  - `verified`: every date in coverage matches the cited official source.
  - `partial`: only some of the period is published or sourced. The notes explain what is missing.
- `scope` names the schedule an overlay follows. For example, Vietnam's overlay follows the government office schedule. Private employers can follow a different schedule.

## Overlays in this repo

| Overlay | Status | Coverage |
| --- | --- | --- |
| `holidays/SG/2027.yaml` | verified | 2027-01-01 to 2027-12-31 |
| `holidays/VN/2027.yaml` | verified | 2027-01-01 to 2027-12-31 |
| `holidays/CN/2027.yaml` | verified | 2027-01-01 to 2027-12-31 |
| `holidays/SG/2026.yaml` | verified | 2026-12-28 to 2026-12-31 |
| `holidays/VN/2026.yaml` | verified | 2026-12-28 to 2026-12-31 |
| `holidays/CN/2026.yaml` | verified | 2026-12-28 to 2026-12-31 |

The 2026 overlays cover only the days of 2026 that fall in 2027-C1. Counts for earlier 2026 cycles therefore report as not final.

JSON Schemas for both file types are in `schemas/`. `common-cycles validate` also checks the rules a schema cannot express: the calendar rule, sorted and unique dates, dates inside coverage, and makeup workdays that fall on weekends.

## Working days

A date is a working day for a country when it is a weekday and not a holiday, or when it is a listed makeup workday. A shared working day is one that every selected country works. For example, a mainland China makeup Sunday is a working day in CN but not a shared one.

A count is final only when every date in the range falls inside the coverage of a `verified` overlay. Otherwise the CLI prints `NOT FINAL`, and the JSON output sets `"final": false` and lists the uncovered dates.

For reference, 2027-C1 (2026-12-28 to 2027-02-07) has 30 weekdays:

| | Working days | Days off on weekdays | Makeup workdays |
| --- | --- | --- | --- |
| SG | 29 | Jan 1 | none |
| VN | 27 | Jan 1, Feb 4, Feb 5 | none |
| CN | 29 | Jan 1, Feb 5 | Sun Jan 31 |
| Shared | 27 | | |

The free week from 2027-02-08 to 2027-02-14 has no shared working day.

## Command-line tool

The tool needs Node.js 20 or later and has no dependencies. It works offline.

```sh
node bin/common-cycles.mjs validate
node bin/common-cycles.mjs count --cycle 2027-C1
node bin/common-cycles.mjs count --from 2027-02-08 --to 2027-02-14 --countries SG,CN --json
node bin/common-cycles.mjs export json --year 2027
node bin/common-cycles.mjs export ics --year 2027 --holidays > common-cycles-2027.ics
node bin/common-cycles.mjs build-dist
node bin/common-cycles.mjs plan --file local/planning/events.json --from 2027-02-01 --to 2027-02-28
npm test
```

The ICS export holds all-day events with stable UIDs, such as `2027-C1@common-cycles`, so a re-import updates events instead of duplicating them. Pass `--stamp 20270101T000000Z` for output that is identical from run to run.

`build-dist` regenerates `dist/` from the published files with a fixed timestamp, and `npm test` fails if the committed `dist/` files are out of date.

### Private overrides

To add your own closures or extra working days, write an overrides file and keep it private:

```json
{ "overrides": [{ "country": "SG", "date": "2027-03-01", "kind": "off", "name": "Office closure" }] }
```

`kind` is `off` or `work`. `count` reads every `.json` or `.yaml` overrides file in `local/` (planning files are skipped), plus any file passed with `--overrides FILE`. Git ignores `local/` and `*.local.json` / `*.local.yaml` files, so private dates stay out of commits. An override changes the count for its date, but cannot make a count final.

## Planning overlays

A planning overlay is a separate, optional file of dated events, each with readiness lead times. This repo publishes no events: keep your files in `local/`, for example `local/planning/`, which git ignores, so they stay out of commits. `validate`, `export`, `count` and `build-dist` never read planning files; when `count` scans `local/` for overrides, it skips them.

```json
{
  "version": 1,
  "events": [
    {
      "id": "example-fair",
      "name": "Example Trade Fair",
      "type": "fair",
      "source_markets": ["IN"],
      "destinations": ["SG"],
      "window": { "start": "2027-03-10", "end": "2027-03-12" },
      "confidence": "supported",
      "sources": [{ "url": "https://example.com/fair", "title": "Example fair dates", "checked": "2026-12-01" }],
      "readiness": [
        { "team": "ops", "action": "Confirm staffing", "lead_days": 30 },
        { "team": "marketing", "action": "Publish campaign", "lead_days": 14 }
      ],
      "notes": "",
      "recurrence": "once"
    }
  ]
}
```

- `window` dates are ISO civil dates, and both ends are inclusive.
- A milestone is due `lead_days` calendar days before the occurrence starts. Weekends and holidays are not skipped. Here, staffing is due 2027-02-08 and the campaign 2027-02-24.
- `confidence` is `hypothesis`, `supported` or `confirmed`. `source_markets` and `destinations` hold two-letter codes.
- `recurrence` is `once` or `annual`. An `annual` event repeats on the same month and day each year from the year of its `window`. A window that crosses New Year keeps its length. It cannot start or end on 29 February. Holidays whose date moves from year to year are never extrapolated; list each year as its own `once` event.

The schema is `schemas/planning.schema.json`. `lib/planning.mjs` stands alone, with no imports, so you can copy it into another project:

```js
import { planRange, validatePlanning } from "./lib/planning.mjs";

const errors = validatePlanning(doc); // [] when valid
const plan = planRange(doc, "2027-02-01", "2027-02-28");
// [{ event, start: "2027-03-10", end: "2027-03-12", overlaps: false,
//    milestones: [{ team: "ops", action: "Confirm staffing", lead_days: 30, due: "2027-02-08" }, ...] }]
```

`planRange` returns every occurrence that overlaps the range, or that has a milestone due inside it, sorted by start date. A later event with an earlier deadline is therefore included, with `overlaps: false`. Each result lists all of its milestones. `planRange` throws on an invalid document.

From the command line:

```sh
node bin/common-cycles.mjs plan --file local/planning/events.json --from 2027-02-01 --to 2027-02-28 [--json]
```

## Contributing

To add or correct an overlay, cite an official public source in `sources`, set `coverage` to exactly the range that source settles, and run `npm test`. Do not add a date the source does not state. See [AGENTS.md](AGENTS.md).

## License

MIT
