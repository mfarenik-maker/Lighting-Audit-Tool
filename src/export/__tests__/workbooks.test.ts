import { describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { blankEntryFields, emptyData } from "@/domain/model";
import { addEntry, addSite } from "@/domain/ops";
import { buildAllWorkbook, buildSiteWorkbook } from "../workbooks";

function sample() {
  let { data, site } = addSite(emptyData(), "Plant A", 4000);
  data = addEntry(data, site.id, { ...blankEntryFields(), generalLocation: "Shop", fixtureType: "High Bay", lampType: "MH", quantity: 10, lampCount: 1, lampWattage: 400, burnHours: 4000, photos: ["photos/a.jpg", "photos/b.jpg"] }).data;
  data = addEntry(data, site.id, { ...blankEntryFields(), generalLocation: "Office", fixtureType: "Troffer", fixtureSize: "2x4", lampType: "T8", quantity: 20, lampCount: 3, lampWattage: 32.5, burnHours: null }).data;
  const other = addSite(data, "Plant B");
  data = addEntry(other.data, other.site.id, { ...blankEntryFields(), generalLocation: "Yard", quantity: 2, lampCount: 1, lampWattage: 150, burnHours: 4380 }).data;
  return { data, site };
}

async function read(bytes: Uint8Array) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(bytes as never);
  return wb;
}

describe("site workbook", () => {
  it("is a real .xlsx with an Entries sheet and a Summary sheet", async () => {
    const { data, site } = sample();
    const entries = data.entries.filter((e) => e.siteId === site.id);
    const bytes = await buildSiteWorkbook(site, entries, { filterNote: "Lamp Type: MH" });
    expect([...bytes.slice(0, 2)]).toEqual([0x50, 0x4b]); // zip signature: a real Excel file
    const wb = await read(bytes);
    expect(wb.worksheets.map((w) => w.name)).toEqual(["Entries", "Summary"]);
    const ws = wb.getWorksheet("Entries")!;
    expect(ws.getCell("A1").value).toBe("Lighting Audit: Plant A");
    expect(String(ws.getCell("A2").value)).toContain("16,000 kWh per year");
    expect(ws.getCell("A3").value).toBe("Filtered: Lamp Type: MH");
    const header = ws.getRow(5).values as unknown[];
    expect(header).toContain("Fixture Summary");
    expect(header).toContain("Photos");
    expect(header).toHaveLength(18 + 1); // exceljs row arrays start at index 1
    const first = ws.getRow(6);
    expect(first.getCell(3).value).toBe("1L 400w MH HB");
    expect(first.getCell(15).value).toBe(16000); // kWh stays a number
    expect(first.getCell(16).value).toBe("photos/a.jpg; photos/b.jpg");
    const second = ws.getRow(7);
    expect(second.getCell(8).value).toBe(32.5); // decimals kept
    expect(second.getCell(15).value).toBeNull(); // no burn hours → blank kWh
    const totals = ws.getRow(8);
    expect(totals.getCell(1).value).toBe("Total");
    expect(totals.getCell(9).value).toBe(30);
  });

  it("summarises fixtures and lamps by type", async () => {
    const { data, site } = sample();
    const wb = await read(await buildSiteWorkbook(site, data.entries.filter((e) => e.siteId === site.id)));
    const sum = wb.getWorksheet("Summary")!;
    const cells: string[] = [];
    sum.eachRow((r) => cells.push((r.values as unknown[]).slice(1).join("|")));
    expect(cells).toContain("Fixtures by Type");
    expect(cells).toContain("Troffer|20|0.6666666666666666");
    expect(cells).toContain("T8|60|0.8571428571428571");
    expect(cells).toContain("MH|10|0.14285714285714285");
  });

  it("embeds chart pictures when given", async () => {
    const { data, site } = sample();
    // 1×1 transparent PNG
    const png = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII="), (c) => c.charCodeAt(0));
    const wb = await read(await buildSiteWorkbook(site, data.entries, { charts: { fixtures: png, lamps: png } }));
    expect(wb.getWorksheet("Summary")!.getImages()).toHaveLength(2);
  });
});

describe("export-all workbook", () => {
  it("puts site name, status and date on every row, plus a Sites sheet", async () => {
    const { data } = sample();
    const wb = await read(await buildAllWorkbook(data.sites, data.entries));
    const ws = wb.getWorksheet("All Entries")!;
    expect((ws.getRow(1).values as unknown[]).slice(1, 4)).toEqual(["Site Name", "Site Status", "Site Created"]);
    expect(ws.getRow(4).getCell(1).value).toBe("Plant B");
    expect(ws.getRow(4).getCell(2).value).toBe("In Progress");
    const sites = wb.getWorksheet("Sites")!;
    expect((sites.getRow(2).values as unknown[]).slice(1, 6)).toEqual(["Plant A", "In Progress", expect.any(String), 2, 30]);
  });
});
