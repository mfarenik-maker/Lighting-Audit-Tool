import { describe, expect, it } from "vitest";
import { blankEntryFields, type Entry, type Site } from "../model";
import {
  dashboardStats,
  entryKwh,
  filterEntries,
  filterOptions,
  fixtureSizeOptions,
  fixtureSummary,
  fixturesByType,
  formatKwh,
  isCustomSize,
  isFiltering,
  lampsByType,
  missingRequired,
  NO_FILTERS,
  sortAndSearchSites,
  totalFixtures,
  totalKwh,
} from "../rules";

let n = 0;
function entry(over: Partial<Entry> = {}): Entry {
  n++;
  return {
    ...blankEntryFields(),
    id: `e${n}`,
    siteId: "s1",
    createdAt: "2026-12-14T09:00:00-08:00",
    updatedAt: "2026-12-14T09:00:00-08:00",
    ...over,
  };
}

const site = (over: Partial<Site>): Site => ({
  id: "s",
  name: "Site",
  status: "In Progress",
  defaultBurnHours: null,
  createdAt: "2026-01-01T00:00:00-08:00",
  updatedAt: "2026-01-01T00:00:00-08:00",
  ...over,
});

describe("kWh", () => {
  it("is quantity × lamps × watts × hours ÷ 1000", () => {
    expect(entryKwh(entry({ quantity: 10, lampCount: 2, lampWattage: 32, burnHours: 3000 }))).toBe(1920);
  });
  it("keeps decimals (old app dropped them)", () => {
    expect(entryKwh(entry({ quantity: 1, lampCount: 1, lampWattage: 25.5, burnHours: 1000 }))).toBe(25.5);
  });
  it("is blank when burn hours are blank or zero", () => {
    expect(entryKwh(entry({ quantity: 1, lampCount: 1, lampWattage: 32, burnHours: null }))).toBeNull();
    expect(entryKwh(entry({ quantity: 1, lampCount: 1, lampWattage: 32, burnHours: 0 }))).toBeNull();
  });
  it("totals and formats", () => {
    const list = [
      entry({ quantity: 1, lampCount: 1, lampWattage: 100, burnHours: 1000 }),
      entry({ quantity: 2, lampCount: 1, lampWattage: 50, burnHours: null }),
      entry({ quantity: 3, lampCount: 2, lampWattage: 10.25, burnHours: 2000 }),
    ];
    expect(totalKwh(list)).toBeCloseTo(223);
    expect(formatKwh(1234.56)).toBe("1,234.6");
    expect(formatKwh(null)).toBe("");
  });
});

describe("fixture summary", () => {
  it("matches the old shorthand", () => {
    expect(
      fixtureSummary(entry({ fixtureSize: "4'", lampCount: 2, lampWattage: 32, lampType: "T8", fixtureType: "Industrial Strip" })),
    ).toBe("4' 2L 32w T8 IS");
  });
  it("skips blanks and keeps unknown types as written", () => {
    expect(fixtureSummary(entry({ lampWattage: 150, fixtureType: "Something" }))).toBe("150w Something");
    expect(fixtureSummary(entry({ fixtureType: "Troffer", lampType: "LED" }))).toBe("LED PT");
  });
});

describe("fixture sizes", () => {
  it("changes with fixture type", () => {
    expect(fixtureSizeOptions("Vapor Tight")).toEqual(["2'", "3'", "4'", "8'"]);
    expect(fixtureSizeOptions("Troffer")).toEqual(["1x4", "2x2", "2x4"]);
    expect(fixtureSizeOptions("Recessed Square")).toEqual(['4"', '6"', '8"', '10"', '12"']);
    expect(fixtureSizeOptions("High Bay")).toEqual([]);
  });
  it("detects custom sizes", () => {
    expect(isCustomSize("Troffer", "2x2")).toBe(false);
    expect(isCustomSize("Troffer", "1x1")).toBe(true);
    expect(isCustomSize("Troffer", "")).toBe(false);
    expect(isCustomSize("High Bay", "anything")).toBe(false);
  });
});

describe("required fields", () => {
  it("lists what's missing", () => {
    expect(missingRequired(blankEntryFields())).toEqual([
      "General Location",
      "Fixture Type",
      "Quantity",
      "Lamp Count",
      "Lamp Type",
      "Lamp Wattage",
      "Mounting Type",
    ]);
  });
  it("is empty when all are filled (zero counts as filled)", () => {
    expect(
      missingRequired({
        ...blankEntryFields(),
        generalLocation: "Warehouse",
        fixtureType: "High Bay",
        quantity: 0,
        lampCount: 1,
        lampType: "MH",
        lampWattage: 400,
        mountingType: "Suspended",
      }),
    ).toEqual([]);
  });
  it("treats spaces as blank", () => {
    expect(missingRequired({ ...blankEntryFields(), generalLocation: "  " })).toContain("General Location");
  });
});

describe("charts", () => {
  const list = [
    entry({ fixtureType: "High Bay", lampType: "MH", quantity: 10, lampCount: 1 }),
    entry({ fixtureType: "Troffer", lampType: "T8", quantity: 20, lampCount: 3 }),
    entry({ fixtureType: "High Bay", lampType: "LED", quantity: 5, lampCount: 1 }),
    entry({ fixtureType: "", lampType: "", quantity: 2, lampCount: 1 }),
    entry({ fixtureType: "Flood", quantity: 0 }),
  ];
  it("counts fixtures by quantity, biggest first", () => {
    expect(fixturesByType(list)).toEqual([
      { label: "Troffer", value: 20 },
      { label: "High Bay", value: 15 },
      { label: "Unspecified", value: 2 },
    ]);
  });
  it("counts lamps as quantity × lamps per fixture", () => {
    expect(lampsByType(list)).toEqual([
      { label: "T8", value: 60 },
      { label: "MH", value: 10 },
      { label: "LED", value: 5 },
      { label: "Unspecified", value: 2 },
    ]);
  });
});

describe("search and filters", () => {
  const list = [
    entry({ generalLocation: "Warehouse", fixtureType: "High Bay", lampType: "MH", notes: "rusty" }),
    entry({ generalLocation: "Office", fixtureType: "Troffer", lampType: "T8", controls: "Occupancy sensor" }),
    entry({ generalLocation: "Office", fixtureType: "Recessed Can", lampType: "CFL", fixtureSize: '6"' }),
  ];
  it("searches many fields, ignoring case", () => {
    expect(filterEntries(list, { ...NO_FILTERS, search: "RUSTY" })).toHaveLength(1);
    expect(filterEntries(list, { ...NO_FILTERS, search: "occupancy" })).toHaveLength(1);
    expect(filterEntries(list, { ...NO_FILTERS, search: "RC" })).toHaveLength(1); // via the summary abbreviation
  });
  it("combines dropdown filters", () => {
    expect(filterEntries(list, { ...NO_FILTERS, generalLocation: "Office" })).toHaveLength(2);
    expect(filterEntries(list, { ...NO_FILTERS, generalLocation: "Office", lampType: "T8" })).toHaveLength(1);
  });
  it("only offers values that exist", () => {
    expect(filterOptions(list, "generalLocation")).toEqual(["Office", "Warehouse"]);
    expect(filterOptions(list, "ceilingType")).toEqual([]);
  });
  it("knows when filtering is on", () => {
    expect(isFiltering(NO_FILTERS)).toBe(false);
    expect(isFiltering({ ...NO_FILTERS, search: " x " })).toBe(true);
    expect(isFiltering({ ...NO_FILTERS, mountingType: "Wall" })).toBe(true);
  });
});

describe("dashboard", () => {
  it("counts fixtures by quantity, not rows (old bug)", () => {
    const list = [entry({ quantity: 40 }), entry({ quantity: 2 })];
    expect(totalFixtures(list)).toBe(42);
    const stats = dashboardStats([site({ status: "Complete" }), site({}), site({})], list);
    expect(stats).toMatchObject({ totalSites: 3, completed: 1, inProgress: 2, totalEntries: 2, totalFixtures: 42 });
  });
  it("sorts newest first by default and searches by name", () => {
    const sites = [
      site({ id: "a", name: "Alpha", createdAt: "2026-01-01T10:00:00-08:00" }),
      site({ id: "b", name: "Bravo", createdAt: "2026-03-01T10:00:00-08:00" }),
      site({ id: "c", name: "Charlie", createdAt: "2026-02-01T10:00:00-08:00" }),
    ];
    expect(sortAndSearchSites(sites, "").map((s) => s.id)).toEqual(["b", "c", "a"]);
    expect(sortAndSearchSites(sites, "", "oldest").map((s) => s.id)).toEqual(["a", "c", "b"]);
    expect(sortAndSearchSites(sites, "", "name").map((s) => s.id)).toEqual(["a", "b", "c"]);
    expect(sortAndSearchSites(sites, "rav").map((s) => s.id)).toEqual(["b"]);
  });
});
