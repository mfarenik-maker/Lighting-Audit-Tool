import { describe, expect, it } from "vitest";
import { zipSync, strToU8 } from "fflate";
import { blankEntryFields, emptyData } from "../model";
import { addEntry, addSite } from "../ops";
import { buildAuditPackage, mergeImportedAudit, PackageError, parseAuditPackage } from "../auditPackage";

function sample() {
  let { data, site } = addSite(emptyData(), "Plant A");
  data = addEntry(data, site.id, { ...blankEntryFields(), generalLocation: "Shop", photos: ["photos/a.jpg", "photos/gone.jpg"] }).data;
  data = addEntry(data, site.id, { ...blankEntryFields(), generalLocation: "Office" }).data;
  data = addEntry(addSite(data, "Other").data, data.sites[0].id, { ...blankEntryFields(), generalLocation: "Yard" }).data;
  return { data, site };
}
const photoStore: Record<string, Uint8Array> = { "photos/a.jpg": new Uint8Array([1, 2, 3]) };
const readPhoto = async (p: string) => photoStore[p] ?? null;

describe("audit package", () => {
  it("round-trips one audit with its photos and reports missing ones", async () => {
    const { data, site } = sample();
    const { zip, missingPhotos } = await buildAuditPackage(data, site.id, readPhoto);
    expect(missingPhotos).toEqual(["photos/gone.jpg"]);
    const pkg = parseAuditPackage(zip);
    expect(pkg.site.name).toBe("Plant A");
    expect(pkg.entries.map((e) => e.generalLocation)).toEqual(["Shop", "Office", "Yard"]);
    expect([...pkg.photos.get("photos/a.jpg")!]).toEqual([1, 2, 3]);
  });

  it("imports into another folder keeping ids, and links photos to their new files", async () => {
    const { data, site } = sample();
    const pkg = parseAuditPackage((await buildAuditPackage(data, site.id, readPhoto)).zip);
    const { data: merged, site: added } = mergeImportedAudit(emptyData(), pkg, new Map([["photos/a.jpg", "photos/new-a.jpg"]]));
    expect(added.id).toBe(site.id);
    expect(added.name).toBe("Plant A");
    expect(merged.entries).toHaveLength(3);
    expect(merged.entries[0].photos).toEqual(["photos/new-a.jpg"]); // missing photo dropped
  });

  it("gets new ids and a (copy) name when imported where it already exists", async () => {
    const { data, site } = sample();
    const pkg = parseAuditPackage((await buildAuditPackage(data, site.id, readPhoto)).zip);
    const { data: merged, site: added } = mergeImportedAudit(data, pkg, new Map());
    expect(added.id).not.toBe(site.id);
    expect(added.name).toBe("Plant A (copy)");
    const ids = merged.entries.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(merged.entries.filter((e) => e.siteId === added.id)).toHaveLength(3);
    expect(merged.entries.filter((e) => e.siteId === site.id)).toHaveLength(3); // original untouched
  });

  it("rejects files that aren't audit packages", () => {
    expect(() => parseAuditPackage(new Uint8Array([1, 2, 3]))).toThrow(PackageError);
    expect(() => parseAuditPackage(zipSync({ "hello.txt": strToU8("hi") }))).toThrow(/isn't a Lumos audit package/);
    const two = { schemaVersion: 1, sites: [{ id: "a" }, { id: "b" }], entries: [] };
    expect(() => parseAuditPackage(zipSync({ "lumos-audit.json": strToU8(JSON.stringify(two)) }))).toThrow(/exactly one/);
  });
});
