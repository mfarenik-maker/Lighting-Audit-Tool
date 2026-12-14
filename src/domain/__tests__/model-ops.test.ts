import { describe, expect, it } from "vitest";
import {
  blankEntryFields,
  DataFileError,
  emptyData,
  localDate,
  localTimestamp,
  parseAuditData,
  SCHEMA_VERSION,
  serializeAuditData,
  toNumber,
} from "../model";
import {
  addEntry,
  addSite,
  copyFields,
  deleteEntry,
  deleteSite,
  entriesForSite,
  newEntryFields,
  previousEntry,
  renameSite,
  restoreEntry,
  setSiteStatus,
  updateEntry,
} from "../ops";

describe("local dates", () => {
  it("uses the device's local date, not UTC (old off-by-one-day bug)", () => {
    // 5:30 PM local time. In UTC this can already be the next day on the West Coast.
    const d = new Date(2026, 11, 14, 17, 30, 0);
    expect(localDate(d)).toBe("2026-12-14");
    expect(localTimestamp(d)).toMatch(/^2026-12-14T17:30:00[+-]\d{2}:\d{2}$/);
    expect(Date.parse(localTimestamp(d))).toBe(d.getTime());
  });
});

describe("toNumber", () => {
  it("handles numbers, text and blanks", () => {
    expect(toNumber(25.5)).toBe(25.5);
    expect(toNumber(" 25.5 ")).toBe(25.5);
    expect(toNumber("")).toBeNull();
    expect(toNumber("abc")).toBeNull();
    expect(toNumber(null)).toBeNull();
    expect(toNumber(NaN)).toBeNull();
  });
});

describe("data file", () => {
  it("round-trips", () => {
    let { data, site } = addSite(emptyData(), "Test Site", 4000);
    ({ data } = addEntry(data, site.id, { ...blankEntryFields(), quantity: 3, lampWattage: 25.5 }));
    expect(parseAuditData(serializeAuditData(data))).toEqual(data);
  });
  it("fills in missing fields and turns text numbers into numbers", () => {
    const parsed = parseAuditData(
      JSON.stringify({
        schemaVersion: 1,
        sites: [{ id: "s1", name: "A" }],
        entries: [
          { id: "e1", siteId: "s1", quantity: "12", lampWattage: "25.5", photos: ["photos/x.jpg", ""] },
          { id: "e2", siteId: "missing-site" },
        ],
      }),
    );
    expect(parsed.sites[0].status).toBe("In Progress");
    expect(parsed.entries).toHaveLength(1);
    expect(parsed.entries[0]).toMatchObject({ quantity: 12, lampWattage: 25.5, burnHours: null, photos: ["photos/x.jpg"] });
  });
  it("rejects damaged, foreign or newer files with a clear message", () => {
    expect(() => parseAuditData("{not json")).toThrow(DataFileError);
    expect(() => parseAuditData("[]")).toThrow(/expected format/);
    expect(() => parseAuditData('{"hello": 1}')).toThrow(/doesn't look like a Lumos/);
    expect(() => parseAuditData(JSON.stringify({ schemaVersion: SCHEMA_VERSION + 1 }))).toThrow(/newer version/);
  });
});

describe("operations", () => {
  function setup() {
    let { data, site } = addSite(emptyData(), "  Main Plant  ", 3000);
    const other = addSite(data, "Other");
    data = other.data;
    const e1 = addEntry(data, site.id, { ...blankEntryFields(), generalLocation: "A", photos: ["photos/1.jpg"] });
    const e2 = addEntry(e1.data, site.id, { ...blankEntryFields(), generalLocation: "B", photos: ["photos/2.jpg"] });
    const e3 = addEntry(e2.data, other.site.id, { ...blankEntryFields(), generalLocation: "C" });
    return { data: e3.data, site, other: other.site, e1: e1.entry, e2: e2.entry, e3: e3.entry };
  }

  it("creates sites as In Progress with a trimmed name and unique ids", () => {
    const { site, other } = setup();
    expect(site.name).toBe("Main Plant");
    expect(site.status).toBe("In Progress");
    expect(site.id).not.toBe(other.id);
  });

  it("renames and completes/reopens", () => {
    const { data, site } = setup();
    let d = renameSite(data, site.id, " New ");
    d = setSiteStatus(d, site.id, "Complete");
    expect(d.sites.find((s) => s.id === site.id)).toMatchObject({ name: "New", status: "Complete" });
    expect(data.sites.find((s) => s.id === site.id)!.name).toBe("Main Plant"); // original untouched
  });

  it("deletes a site and all its entries in one change, returning photos to clean up", () => {
    const { data, site, other } = setup();
    const { data: d, removedPhotos } = deleteSite(data, site.id);
    expect(d.sites.map((s) => s.id)).toEqual([other.id]);
    expect(d.entries.map((e) => e.generalLocation)).toEqual(["C"]);
    expect(removedPhotos).toEqual(["photos/1.jpg", "photos/2.jpg"]);
  });

  it("won't add an entry to a missing site", () => {
    expect(() => addEntry(emptyData(), "nope", blankEntryFields())).toThrow();
  });

  it("updates an entry", () => {
    const { data, e1 } = setup();
    const d = updateEntry(data, e1.id, { quantity: 7 });
    expect(d.entries.find((e) => e.id === e1.id)!.quantity).toBe(7);
  });

  it("deletes an entry and can undo it in the same place", () => {
    const { data, e1 } = setup();
    const del = deleteEntry(data, e1.id);
    expect(del.data.entries).toHaveLength(2);
    const back = restoreEntry(del.data, del.removed!, del.index);
    expect(back.entries).toEqual(data.entries);
    expect(restoreEntry(back, del.removed!, del.index)).toBe(back); // no duplicate
  });

  it("finds the previous entry and copies it without photos", () => {
    const { data, site, e2 } = setup();
    expect(entriesForSite(data, site.id)).toHaveLength(2);
    const prev = previousEntry(data, site.id)!;
    expect(prev.id).toBe(e2.id);
    const fields = copyFields(prev);
    expect(fields.generalLocation).toBe("B");
    expect(fields.photos).toEqual([]);
    expect("id" in fields).toBe(false);
  });

  it("pre-fills default burn hours on new entries", () => {
    const { site } = setup();
    expect(newEntryFields(site).burnHours).toBe(3000);
  });
});
