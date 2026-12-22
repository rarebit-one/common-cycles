// Reads the published files. Every file is JSON-compatible YAML, so JSON.parse reads it
// with no YAML library.
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
export const COUNTRIES = ["SG", "VN", "CN"];

export function readJson(path) {
  const text = readFileSync(path, "utf8");
  try {
    return JSON.parse(text);
  } catch (err) {
    throw new SyntaxError(`${path}: not JSON-compatible YAML (${err.message})`);
  }
}

const yearFiles = (dir) =>
  existsSync(dir)
    ? readdirSync(dir)
        .filter((f) => /^\d{4}\.yaml$/.test(f))
        .sort()
    : [];

export function listCycleFiles(root = ROOT) {
  return yearFiles(join(root, "cycles")).map((f) => ({ path: join(root, "cycles", f), year: Number(f.slice(0, 4)) }));
}

export function listOverlayFiles(root = ROOT) {
  return COUNTRIES.flatMap((country) =>
    yearFiles(join(root, "holidays", country)).map((f) => ({
      path: join(root, "holidays", country, f),
      country,
      year: Number(f.slice(0, 4)),
    })),
  );
}

export function loadCycles(root = ROOT) {
  return listCycleFiles(root).map(({ path }) => readJson(path));
}

export function loadYear(year, root = ROOT) {
  const path = join(root, "cycles", `${year}.yaml`);
  if (!existsSync(path)) throw new RangeError(`no cycle file for ${year}`);
  return readJson(path);
}

export function loadOverlays(root = ROOT) {
  return listOverlayFiles(root).map(({ path }) => readJson(path));
}
