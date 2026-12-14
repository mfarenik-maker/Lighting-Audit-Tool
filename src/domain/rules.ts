// The one shared copy of Lumos's choice lists and calculations.
// (The old app repeated these in several screens.)
import type { Entry, EntryFields, Site } from "./model";

export const FIXTURE_TYPES = [
  "High Bay",
  "Troffer",
  "Recessed Can",
  "Recessed Square",
  "Industrial Strip",
  "Surface Mounted Wrap",
  "Vapor Tight",
  "Track Head",
  "Jelly Jar",
  "Lamp Holder",
  "Wall Pack",
  "Canopy",
  "Area Light",
  "Flood",
] as const;

export const LAMP_TYPES = ["MH", "HPS", "T8", "T12", "T5", "INC", "CFL", "LED", "Other"] as const;
export const CEILING_TYPES = ["Open", "T-Grid", "Hard", "N/A"] as const;
export const MOUNTING_TYPES = [
  "Recessed",
  "Surface",
  "Suspended",
  "Wall",
  "Tennon Slip Fitter",
  "Yoke",
  "Direct Arm",
] as const;

export const FIXTURE_ABBREVIATIONS: Record<string, string> = {
  "High Bay": "HB",
  Troffer: "PT",
  "Recessed Can": "RC",
  "Recessed Square": "RS",
  "Industrial Strip": "IS",
  "Surface Mounted Wrap": "SMW",
  "Vapor Tight": "VT",
  "Track Head": "TH",
  "Jelly Jar": "JJ",
  "Lamp Holder": "LH",
  "Wall Pack": "WP",
  Canopy: "CPY",
  "Area Light": "AR",
  Flood: "FL",
};

/** Size choices for a fixture type. An empty list means "plain text box". Every list also allows Custom. */
export function fixtureSizeOptions(fixtureType: string): string[] {
  switch (fixtureType) {
    case "Industrial Strip":
    case "Vapor Tight":
    case "Surface Mounted Wrap":
      return ["2'", "3'", "4'", "8'"];
    case "Troffer":
      return ["1x4", "2x2", "2x4"];
    case "Recessed Can":
    case "Recessed Square":
      return ['4"', '6"', '8"', '10"', '12"'];
    default:
      return [];
  }
}

/** True when a saved size isn't one of the type's preset choices (so the form shows the Custom box). */
export function isCustomSize(fixtureType: string, size: string): boolean {
  const opts = fixtureSizeOptions(fixtureType);
  return opts.length > 0 && size !== "" && !opts.includes(size);
}

const numText = (n: number | null) => (n == null ? "" : String(n));

/** Shorthand like `4' 2L 32w T8 IS`. */
export function fixtureSummary(e: Pick<Entry, "fixtureSize" | "lampCount" | "lampWattage" | "lampType" | "fixtureType">): string {
  const parts: string[] = [];
  if (e.fixtureSize) parts.push(e.fixtureSize);
  if (e.lampCount != null) parts.push(`${numText(e.lampCount)}L`);
  if (e.lampWattage != null) parts.push(`${numText(e.lampWattage)}w`);
  if (e.lampType) parts.push(e.lampType);
  const abbr = FIXTURE_ABBREVIATIONS[e.fixtureType] ?? e.fixtureType;
  if (abbr) parts.push(abbr);
  return parts.join(" ");
}

/**
 * kWh per year = Quantity × Lamp Count × Lamp Wattage × Burn Hours ÷ 1000.
 * Blank burn hours gives null (shown as blank). Decimals are kept.
 */
export function entryKwh(e: Pick<Entry, "quantity" | "lampCount" | "lampWattage" | "burnHours">): number | null {
  if (!e.burnHours) return null;
  return ((e.quantity ?? 0) * (e.lampCount ?? 0) * (e.lampWattage ?? 0) * e.burnHours) / 1000;
}

export function totalKwh(entries: Entry[]): number {
  return entries.reduce((sum, e) => sum + (entryKwh(e) ?? 0), 0);
}

export function formatKwh(kwh: number | null): string {
  if (kwh == null) return "";
  return kwh.toLocaleString("en-US", { maximumFractionDigits: 1 });
}

export function totalFixtures(entries: Entry[]): number {
  return entries.reduce((sum, e) => sum + (e.quantity ?? 0), 0);
}

// ---------- Required fields ----------

export const REQUIRED_FIELDS = [
  ["generalLocation", "General Location"],
  ["fixtureType", "Fixture Type"],
  ["quantity", "Quantity"],
  ["lampCount", "Lamp Count"],
  ["lampType", "Lamp Type"],
  ["lampWattage", "Lamp Wattage"],
  ["mountingType", "Mounting Type"],
] as const satisfies readonly (readonly [keyof EntryFields, string])[];

/** Names of required fields that are still empty. Save stays grayed out until this is empty. */
export function missingRequired(f: EntryFields): string[] {
  return REQUIRED_FIELDS.filter(([key]) => {
    const v = f[key];
    return v == null || (typeof v === "string" && v.trim() === "");
  }).map(([, label]) => label);
}

// ---------- Charts ----------

export interface Slice {
  label: string;
  value: number;
}

function breakdown(entries: Entry[], label: (e: Entry) => string, amount: (e: Entry) => number): Slice[] {
  const totals = new Map<string, number>();
  for (const e of entries) {
    const v = amount(e);
    if (v <= 0) continue;
    const k = label(e) || "Unspecified";
    totals.set(k, (totals.get(k) ?? 0) + v);
  }
  return [...totals].map(([l, value]) => ({ label: l, value })).sort((a, b) => b.value - a.value);
}

/** "Fixtures by Type": counts fixture quantity. */
export const fixturesByType = (entries: Entry[]) => breakdown(entries, (e) => e.fixtureType, (e) => e.quantity ?? 0);

/** "Lamps by Type": counts quantity × lamps per fixture. */
export const lampsByType = (entries: Entry[]) =>
  breakdown(entries, (e) => e.lampType, (e) => (e.quantity ?? 0) * (e.lampCount ?? 0));

// ---------- Search and filters (site detail screen) ----------

export interface EntryFilters {
  search: string;
  generalLocation: string;
  fixtureType: string;
  lampType: string;
  mountingType: string;
  ceilingType: string;
}

export const NO_FILTERS: EntryFilters = {
  search: "",
  generalLocation: "",
  fixtureType: "",
  lampType: "",
  mountingType: "",
  ceilingType: "",
};

export const FILTER_FIELDS = ["generalLocation", "fixtureType", "lampType", "mountingType", "ceilingType"] as const;

export function isFiltering(f: EntryFilters): boolean {
  return f.search.trim() !== "" || FILTER_FIELDS.some((k) => f[k] !== "");
}

/** Values that actually appear in these entries, for a filter dropdown. */
export function filterOptions(entries: Entry[], field: (typeof FILTER_FIELDS)[number]): string[] {
  const set = new Set<string>();
  for (const e of entries) {
    const v = e[field].trim();
    if (v) set.add(v);
  }
  return [...set].sort((a, b) => a.localeCompare(b));
}

export function filterEntries(entries: Entry[], f: EntryFilters): Entry[] {
  const q = f.search.trim().toLowerCase();
  return entries.filter((e) => {
    for (const k of FILTER_FIELDS) if (f[k] && e[k].trim() !== f[k]) return false;
    if (!q) return true;
    const hay = [
      e.generalLocation,
      e.specificLocation,
      e.fixtureType,
      e.lampType,
      e.mountingType,
      e.ceilingType,
      e.fixtureSize,
      e.controls,
      e.notes,
      fixtureSummary(e),
    ]
      .join(" ")
      .toLowerCase();
    return hay.includes(q);
  });
}

// ---------- Dashboard ----------

export interface DashboardStats {
  totalSites: number;
  completed: number;
  inProgress: number;
  totalEntries: number;
  totalFixtures: number;
  totalKwh: number;
}

export function dashboardStats(sites: Site[], entries: Entry[]): DashboardStats {
  return {
    totalSites: sites.length,
    completed: sites.filter((s) => s.status === "Complete").length,
    inProgress: sites.filter((s) => s.status !== "Complete").length,
    totalEntries: entries.length,
    totalFixtures: totalFixtures(entries),
    totalKwh: totalKwh(entries),
  };
}

export type SiteSort = "newest" | "oldest" | "name";

export function sortAndSearchSites(sites: Site[], search: string, sort: SiteSort = "newest"): Site[] {
  const q = search.trim().toLowerCase();
  const list = q ? sites.filter((s) => s.name.toLowerCase().includes(q)) : [...sites];
  const time = (s: Site) => Date.parse(s.createdAt) || 0;
  if (sort === "name") list.sort((a, b) => a.name.localeCompare(b.name));
  else if (sort === "oldest") list.sort((a, b) => time(a) - time(b));
  else list.sort((a, b) => time(b) - time(a));
  return list;
}
