// Extra Phase 5 tests: edge cases for kWh math, filters, dashboard, loading files and audit packages.
import { describe, expect, it } from "vitest";
import { strToU8, zipSync } from "fflate";
import {
  blankEntryFields,
  DataFileError,
  emptyData,
  parseAuditData,
  SCHEMA_VERSION,
  serializeAuditData,
  type Entry,
  type Site,
} from "../model";
import { addEntry, addSite } from "../ops";
import {
  dashboardStats,
  entryKwh,
  filterEntries,
  filterOptions,
  fixturesByType,
  formatKwh,
  lampsByType,
  NO_FILTERS,
  sortAndSearchSites,
  totalFixtures,
  totalKwh,
} from "../rules";
import { buildAuditPackage, mergeImportedAudit, parseAuditPackage } from "../auditPackage";
import { describeFilters } from "@/export/actions";

let n = 0;
const entry = (over: Partial<Entry> = {}): Entry => ({
  ...blankEntryFields(),
  id: `e${++n}`,
  siteId: "s1",
  createdAt: "2026-12-14T09:00:00-08:00",
  updatedAt: "2026-12-14T09:00:00-08:00",
  ...over,
});
const site = (over: Partial<Site> = {}): Site => ({
  id: `s${++n}`,
  name: "Site",
  status: "In Progress",
  defaultBurnHours: null,
  createdAt: "2026-01-01T00:00:00-08:00",
  updatedAt: "2026-01-01T00:00:00-08:00",
  ...over,
});
const file = (o: object) => JSON.stringify({ schemaVersion: 1, ...o });

describe("kWh edge cases", () => {
  it("is zero (not blank) when burn hours are set but a factor is zero or missing", () => {
    expect(entryKwh(entry({ quantity: 0, lampCount: 2, lampWattage: 32, burnHours: 1000 }))).toBe(0);
    expect(entryKwh(entry({ quantity: 5, lampCount: null, lampWattage: 32, burnHours: 1000 }))).toBe(0);
    expect(entryKwh(entry({ quantity: 5, lampCount: 1, lampWattage: 0, burnHours: 1000 }))).toBe(0);
  });
  it("is blank for an entry with nothing filled in", () => {
    expect(entryKwh(entry())).toBeNull();
  });
  it("handles decimal burn hours and wattage together", () => {
    expect(entryKwh(entry({ quantity: 2, lampCount: 1, lampWattage: 9.5, burnHours: 8760.5 }))).toBeCloseTo(166.4495);
  });
  it("totals skip blank-burn-hours rows, and an empty list is 0", () => {
    expect(totalKwh([])).toBe(0);
    expect(totalKwh([entry({ quantity: 1, lampCount: 1, lampWattage: 100 })])).toBe(0);
  });
  it("formats zero, rounds to one decimal and groups thousands", () => {
    expect(formatKwh(0)).toBe("0");
    expect(formatKwh(0.04)).toBe("0");
    expect(formatKwh(1234567.89)).toBe("1,234,567.9");
    expect(formatKwh(25.5)).toBe("25.5");
  });
});

describe("dashboard summaries", () => {
  it("is all zeros with no data", () => {
    expect(dashboardStats([], [])).toEqual({ totalSites: 0, completed: 0, inProgress: 0, totalEntries: 0, totalFixtures: 0, totalKwh: 0 });
  });
  it("adds up kWh across sites and ignores blank quantity", () => {
    const list = [
      entry({ quantity: 2, lampCount: 1, lampWattage: 100, burnHours: 1000 }),
      entry({ quantity: null, lampCount: 1, lampWattage: 100, burnHours: 1000 }),
    ];
    expect(totalFixtures(list)).toBe(2);
    expect(dashboardStats([site()], list).totalKwh).toBe(200);
  });
  it("charts group blank types as Unspecified and skip zero amounts", () => {
    const list = [entry({ fixtureType: "", quantity: 3 }), entry({ fixtureType: "Flood", quantity: 0 }), entry({ fixtureType: "Flood", quantity: 1 })];
    expect(fixturesByType(list)).toEqual([
      { label: "Unspecified", value: 3 },
      { label: "Flood", value: 1 },
    ]);
    expect(lampsByType([entry({ lampType: "LED", quantity: 4, lampCount: null })])).toEqual([]);
  });
  it("sorts sites by name ignoring nothing odd, and an empty search returns everything without changing the input", () => {
    const sites = [site({ name: "b" }), site({ name: "A" }), site({ name: "c" })];
    const copy = [...sites];
    expect(sortAndSearchSites(sites, "  ", "name").map((s) => s.name)).toEqual(["A", "b", "c"]);
    expect(sites).toEqual(copy);
    expect(sortAndSearchSites(sites, "zzz")).toEqual([]);
  });
  it("search matches any part of the name, ignoring case and outer spaces", () => {
    const sites = [site({ name: "North Plant" })];
    expect(sortAndSearchSites(sites, "  PLANT ")).toHaveLength(1);
  });
});

describe("filters and search edge cases", () => {
  const list = [
    entry({ generalLocation: "Warehouse", specificLocation: "Aisle 3", fixtureType: "High Bay", lampType: "MH", mountingType: "Suspended", ceilingType: "Open" }),
    entry({ generalLocation: "Office", specificLocation: "Room 12", fixtureType: "Troffer", lampType: "T8", mountingType: "Recessed", ceilingType: "T-Grid", notes: "50% dimmed" }),
  ];
  it("matches every filter field", () => {
    expect(filterEntries(list, { ...NO_FILTERS, fixtureType: "Troffer" })).toHaveLength(1);
    expect(filterEntries(list, { ...NO_FILTERS, mountingType: "Suspended" })).toHaveLength(1);
    expect(filterEntries(list, { ...NO_FILTERS, ceilingType: "T-Grid" })).toHaveLength(1);
  });
  it("combines search with filters", () => {
    expect(filterEntries(list, { ...NO_FILTERS, search: "aisle", lampType: "MH" })).toHaveLength(1);
    expect(filterEntries(list, { ...NO_FILTERS, search: "aisle", lampType: "T8" })).toHaveLength(0);
  });
  it("treats special characters in search as plain text", () => {
    expect(filterEntries(list, { ...NO_FILTERS, search: "50%" })).toHaveLength(1);
    expect(filterEntries(list, { ...NO_FILTERS, search: ".*" })).toHaveLength(0);
  });
  it("ignores spaces around the search and returns all when blank", () => {
    expect(filterEntries(list, { ...NO_FILTERS, search: "  room 12  " })).toHaveLength(1);
    expect(filterEntries(list, { ...NO_FILTERS, search: "   " })).toHaveLength(2);
  });
  it("filter dropdown options are unique, sorted and skip blanks", () => {
    const l = [entry({ lampType: "T8" }), entry({ lampType: "LED" }), entry({ lampType: "T8" }), entry({ lampType: "  " })];
    expect(filterOptions(l, "lampType")).toEqual(["LED", "T8"]);
  });
  it("describes active filters for the export note", () => {
    expect(describeFilters(NO_FILTERS)).toBe("");
    expect(describeFilters({ ...NO_FILTERS, search: " aisle ", lampType: "LED", generalLocation: "Shop" })).toBe(
      'Search "aisle" · General Location: Shop · Lamp Type: LED',
    );
  });
  it("finds entries whose saved value has stray spaces when picked from the dropdown", () => {
    const l = [entry({ generalLocation: " Shop " })];
    const [opt] = filterOptions(l, "generalLocation");
    expect(filterEntries(l, { ...NO_FILTERS, generalLocation: opt })).toHaveLength(1);
  });
});

describe("loading data files", () => {
  it("accepts an old (version 0) file, and a version stored as text", () => {
    expect(parseAuditData(file({ schemaVersion: 0, sites: [{ id: "a", name: "A" }] })).sites).toHaveLength(1);
    const d = parseAuditData(file({ schemaVersion: "1", sites: [] }));
    expect(d.schemaVersion).toBe(SCHEMA_VERSION);
  });
  it("rejects a newer version, and a file with no version", () => {
    expect(() => parseAuditData(file({ schemaVersion: SCHEMA_VERSION + 1 }))).toThrow(/newer version/);
    expect(() => parseAuditData(JSON.stringify({ sites: [] }))).toThrow(/doesn't look like a Lumos/);
  });
  it("rejects empty text, arrays, null and plain values", () => {
    for (const t of ["", "[]", "null", "42", '"hi"', "{"]) expect(() => parseAuditData(t), t).toThrow(DataFileError);
  });
  it("drops entries whose site doesn't exist (orphans) but keeps the rest", () => {
    const d = parseAuditData(
      file({
        sites: [{ id: "a", name: "A" }],
        entries: [
          { id: "1", siteId: "a" },
          { id: "2", siteId: "gone" },
        ],
      }),
    );
    expect(d.entries.map((e) => e.id)).toEqual(["1"]);
  });
  it("tolerates missing sites/entries lists and wrong types", () => {
    expect(parseAuditData(file({ sites: "x", entries: 5 }))).toMatchObject({ sites: [], entries: [] });
    expect(parseAuditData(file({})).sites).toEqual([]);
  });
  it("rejects a site or entry with no id", () => {
    expect(() => parseAuditData(file({ sites: [{ name: "x" }] }))).toThrow(DataFileError);
    expect(() => parseAuditData(file({ sites: [{ id: "a" }], entries: [{ id: "1" }] }))).toThrow(DataFileError);
  });
  it("cleans entry values: junk numbers become blank, zero stays, photos filtered", () => {
    const e = parseAuditData(
      file({
        sites: [{ id: "a" }],
        entries: [{ id: "1", siteId: "a", quantity: "0", lampWattage: "n/a", burnHours: " 12.5 ", fixtureHeight: null, notes: 7, photos: ["photos/x.jpg", "", null] }],
      }),
    ).entries[0];
    expect(e).toMatchObject({ quantity: 0, lampWattage: null, burnHours: 12.5, fixtureHeight: null, notes: "7" });
    expect(e.photos).toEqual(["photos/x.jpg"]);
  });
  it("unknown status becomes In Progress; Complete is kept", () => {
    const d = parseAuditData(file({ sites: [{ id: "a", status: "Done" }, { id: "b", status: "Complete" }] }));
    expect(d.sites.map((s) => s.status)).toEqual(["In Progress", "Complete"]);
  });
  it("fills missing timestamps, and updatedAt falls back to createdAt", () => {
    const s = parseAuditData(file({ sites: [{ id: "a", createdAt: "2026-02-02T10:00:00-08:00" }, { id: "b" }] })).sites;
    expect(s[0].updatedAt).toBe("2026-02-02T10:00:00-08:00");
    expect(s[1].createdAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });
  it("keeps unicode and special characters through a save/load round trip", () => {
    let { data, site: s } = addSite(emptyData(), 'Café "Ñ", 工場');
    data = addEntry(data, s.id, { ...blankEntryFields(), notes: "line1\nline2\ttab", lampWattage: 9.75 }).data;
    expect(parseAuditData(serializeAuditData(data))).toEqual(data);
  });
  it("reports a null site in the file as a damaged file, not a crash", () => {
    expect(() => parseAuditData(file({ sites: [null] }))).toThrow(DataFileError);
  });
});

describe("audit package edge cases", () => {
  const build = async () => {
    let { data, site: s } = addSite(emptyData(), "Plant A");
    data = addEntry(data, s.id, { ...blankEntryFields(), photos: ["photos/a.jpg"] }).data;
    const { zip } = await buildAuditPackage(data, s.id, async () => new Uint8Array([9]));
    return { data, site: s, pkg: parseAuditPackage(zip) };
  };
  it("refuses to build a package for a missing audit", async () => {
    await expect(buildAuditPackage(emptyData(), "nope", async () => null)).rejects.toThrow(/no longer exists/);
  });
  it("skips empty photo files when reading", async () => {
    const { data, site: s } = await build();
    const { zip } = await buildAuditPackage(data, s.id, async () => new Uint8Array());
    expect(parseAuditPackage(zip).photos.size).toBe(0);
  });
  it("rejects a package with a damaged manifest or a newer version", () => {
    expect(() => parseAuditPackage(zipSync({ "lumos-audit.json": strToU8("{oops") }))).toThrow(/damaged/);
    expect(() => parseAuditPackage(zipSync({ "lumos-audit.json": strToU8(file({ schemaVersion: 99, sites: [{ id: "a" }] })) }))).toThrow(/newer/);
    expect(() => parseAuditPackage(zipSync({ "lumos-audit.json": strToU8(file({ sites: [] })) }))).toThrow(/exactly one/);
  });
  it("importing twice never collides, and a third import still works", async () => {
    const { pkg } = await build();
    const once = mergeImportedAudit(emptyData(), pkg, new Map()).data;
    const twice = mergeImportedAudit(once, pkg, new Map()).data;
    const thrice = mergeImportedAudit(twice, pkg, new Map()).data;
    expect(thrice.sites.map((s) => s.name)).toEqual(["Plant A", "Plant A (copy)", "Plant A (copy)"]);
    expect(new Set(thrice.sites.map((s) => s.id)).size).toBe(3);
    expect(new Set(thrice.entries.map((e) => e.id)).size).toBe(3);
    for (const e of thrice.entries) expect(thrice.sites.some((s) => s.id === e.siteId)).toBe(true);
  });
  it("treats a clash on only an entry id as a clash too", async () => {
    const { pkg, site: s } = await build();
    const other = addSite(emptyData(), "Different").data;
    const data = { ...other, entries: [{ ...pkg.entries[0], siteId: other.sites[0].id }] };
    const { site: added, data: merged } = mergeImportedAudit(data, pkg, new Map());
    expect(added.id).not.toBe(s.id);
    expect(added.name).toBe("Plant A (copy)");
    expect(merged.entries).toHaveLength(2);
  });
  it("leaves existing data untouched and doesn't mutate the package", async () => {
    const { pkg } = await build();
    const before = JSON.stringify(pkg.entries);
    const base = addSite(emptyData(), "Mine").data;
    const { data } = mergeImportedAudit(base, pkg, new Map([["photos/a.jpg", "photos/new.jpg"]]));
    expect(base.sites).toHaveLength(1);
    expect(JSON.stringify(pkg.entries)).toBe(before);
    expect(data.entries[0].photos).toEqual(["photos/new.jpg"]);
  });
});
