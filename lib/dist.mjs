// The downloadable calendars in dist/. They are built only from the published files: private
// overrides are never read here. A fixed DTSTAMP keeps the output byte-for-byte reproducible,
// so a test can check that the committed files are current.
import { join } from "node:path";
import { ROOT, loadOverlays, loadYear } from "./data.mjs";
import { cycleEvents, overlayEvents, toIcs } from "./ics.mjs";

export const DIST_YEARS = [2027];
export const DIST_STAMP = "20261222T000000Z";

export function distFiles(root = ROOT) {
  return DIST_YEARS.flatMap((year) => {
    const cycles = cycleEvents(loadYear(year, root));
    const holidays = loadOverlays(root)
      .filter((o) => o.year === year)
      .flatMap(overlayEvents);
    return [
      {
        path: join(root, "dist", `common-cycles-${year}.ics`),
        content: toIcs(cycles, { stamp: DIST_STAMP, name: `Common Cycles ${year}` }),
      },
      {
        path: join(root, "dist", `common-cycles-${year}-with-holidays.ics`),
        content: toIcs([...cycles, ...holidays].sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0)), {
          stamp: DIST_STAMP,
          name: `Common Cycles ${year} with SG, VN and CN holidays`,
        }),
      },
    ];
  });
}
