// Extra Phase 5 tests for what ends up inside the Excel files.
import { describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { blankEntryFields, emptyData, type Entry } from "@/domain/model";
import { addEntry, addSite } from "@/domain/ops";
import { filterEntries, NO_FILTERS } from "@/domain/rules";
import { buildAllWorkbook, buildSiteWorkbook } from "../workbooks";

async function read(bytes: Uint8Array) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(bytes as never);
  return wb;
}

function setup() {
  let { data, site } = addSite(emptyData(), "Plant A");
  const add = (over: Partial<Entry>) => (data = addEntry(data, site.id, { ...blankEntryFields(), ...over }).data);
  add({ generalLocation: "Shop", lampType: "MH", fixtureType: "High Bay", quantity: 10, lampCount: 1, lampWattage: 400, burnHours: 4000 });
  add({ generalLocation: "Office", lampType: "LED", fixtureType: "Troffer", quantity: 5, lampCount: 2, lampWattage: 25.5, burnHours: 2000 });
  add({ generalLocation: "Office", lampType: "LED", fixtureType: "Troffer", quantity: 1, lampCount: 1, lampWattage: 10, burnHours: null, notes: 'has "quotes", commas\nand a line break' });
  return { data, site };
}

describe("site workbook: filtered vs all", () => {
  it("follows the entries it's given and notes the filter in the header and summary", async () => {
    const { data, site } = setup();
    const filtered = filterEntries(data.entries, { ...NO_FILTERS, lampType: "LED" });
    const wb = await read(await buildSiteWorkbook(site, filtered, { filterNote: "Lamp Type: LED" }));
    const ws = wb.getWorksheet("Entries")!;
    expect(String(ws.getCell("A2").value)).toContain("2 entries");
    expect(String(ws.getCell("A2").value)).toContain("6 fixtures");
    expect(String(ws.getCell("A2").value)).toContain("510 kWh per year");
    expect(ws.getCell("A3").value).toBe("Filtered: Lamp Type: LED");
    expect(ws.getRow(6).getCell(1).value).toBe("Office");
    expect(ws.getRow(8).getCell(1).value).toBe("Total"); // 2 rows + totals
    expect(ws.getRow(8).getCell(9).value).toBe(6);
    expect(ws.getRow(8).getCell(15).value).toBeCloseTo(510);
    const sum = wb.getWorksheet("Summary")!;
    const facts: Record<string, unknown> = {};
    sum.eachRow((r) => (facts[String(r.getCell(1).value)] = r.getCell(2).value));
    expect(facts["Entries"]).toBe(2);
    expect(facts["Filtered"]).toBe("Lamp Type: LED");
  });

  it("has no filter note when exporting everything", async () => {
    const { data, site } = setup();
    const wb = await read(await buildSiteWorkbook(site, data.entries));
    const ws = wb.getWorksheet("Entries")!;
    expect(ws.getCell("A3").value).toBeNull();
    expect(ws.getRow(5).getCell(1).value).toBe("General Location"); // header stays on row 5
    expect(ws.getRow(9).getCell(1).value).toBe("Total");
    expect(ws.getRow(9).getCell(9).value).toBe(16);
    expect(ws.getRow(9).getCell(15).value).toBeCloseTo(16000 + 510);
  });

  it("totals row ignores blank kWh and uses one decimal format", async () => {
    const { data, site } = setup();
    const ws = (await read(await buildSiteWorkbook(site, data.entries))).getWorksheet("Entries")!;
    expect(ws.getRow(9).getCell(15).numFmt).toBe("#,##0.0");
    expect(ws.getRow(8).getCell(15).value).toBeNull(); // the entry with no burn hours
  });

  it("keeps quotes, commas and line breaks in notes as plain cell text", async () => {
    const { data, site } = setup();
    const ws = (await read(await buildSiteWorkbook(site, data.entries))).getWorksheet("Entries")!;
    expect(ws.getRow(8).getCell(17).value).toBe('has "quotes", commas\nand a line break');
  });

  it("handles an audit with no entries (just headers and a zero totals row)", async () => {
    const { site } = setup();
    const ws = (await read(await buildSiteWorkbook(site, []))).getWorksheet("Entries")!;
    expect(String(ws.getCell("A2").value)).toContain("0 entries");
    expect(ws.getRow(6).getCell(1).value).toBe("Total");
    expect(ws.getRow(6).getCell(9).value).toBe(0);
  });

  it("says '1 entry' for a single entry, and shows default burn hours on the summary", async () => {
    let { data, site } = addSite(emptyData(), "Solo", 3000);
    data = addEntry(data, site.id, { ...blankEntryFields(), quantity: 1 }).data;
    const wb = await read(await buildSiteWorkbook(site, data.entries));
    expect(String(wb.getWorksheet("Entries")!.getCell("A2").value)).toContain("1 entry");
    const facts: Record<string, unknown> = {};
    wb.getWorksheet("Summary")!.eachRow((r) => (facts[String(r.getCell(1).value)] = r.getCell(2).value));
    expect(facts["Default burn hours"]).toBe(3000);
  });

  it("summary percent columns add up to 100% and kWh total is rounded to one decimal", async () => {
    const { data, site } = setup();
    const sum = (await read(await buildSiteWorkbook(site, data.entries))).getWorksheet("Summary")!;
    const rows: unknown[][] = [];
    sum.eachRow((r) => rows.push((r.values as unknown[]).slice(1)));
    expect(rows).toContainEqual(["Total kWh per year", 16510]);
    const totals = rows.filter((r) => r[0] === "Total");
    expect(totals).toHaveLength(2);
    for (const t of totals) expect(t[2]).toBe(1);
  });
});

describe("export-all workbook", () => {
  it("has one row per entry across sites, a totals row, and per-site totals", async () => {
    const { data } = setup();
    const b = addSite(data, "Plant B");
    const all = addEntry(b.data, b.site.id, { ...blankEntryFields(), quantity: 2, lampCount: 1, lampWattage: 100, burnHours: 1000 }).data;
    const wb = await read(await buildAllWorkbook(all.sites, all.entries));
    const ws = wb.getWorksheet("All Entries")!;
    expect(ws.getRow(5).getCell(1).value).toBe("Plant B");
    const totals = ws.getRow(6);
    expect(totals.getCell(1).value).toBe("Total");
    expect(totals.getCell(12).value).toBe(18); // Quantity column is shifted right by the 3 site columns
    const sites = wb.getWorksheet("Sites")!;
    expect((sites.getRow(3).values as unknown[]).slice(1)).toEqual(["Plant B", "In Progress", expect.any(String), 1, 2, 200]);
  });

  it("copes with no sites or entries", async () => {
    const wb = await read(await buildAllWorkbook([], []));
    expect(wb.getWorksheet("All Entries")!.getRow(2).getCell(1).value).toBe("Total");
    expect(wb.getWorksheet("Sites")!.rowCount).toBe(1);
  });

  it("leaves site columns blank for an orphan entry", async () => {
    const { data } = setup();
    const wb = await read(await buildAllWorkbook([], data.entries));
    const row = wb.getWorksheet("All Entries")!.getRow(2);
    expect(row.getCell(1).value ?? "").toBe("");
  });
});
