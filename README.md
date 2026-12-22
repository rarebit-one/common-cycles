# Common Cycles

A shared six-week planning calendar, with public-holiday overlays for Singapore, Vietnam and mainland China.

Every data file is JSON-compatible YAML. It parses as YAML, and also as plain JSON, so you need no YAML library to read it.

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

More overlays are coming: VN and CN for 2027, and the window from 2026-12-28 to 2026-12-31 that the first 2027 cycle needs. The CLI, the schemas, and the JSON and ICS exports will follow too.

## License

MIT
