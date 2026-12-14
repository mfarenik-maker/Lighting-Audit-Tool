// Real Excel (.xlsx) files: one audit (with a summary sheet and charts) or every audit at once.
import type { Workbook, Worksheet } from "exceljs";
import type { Entry, Site } from "@/domain/model";
import { entryKwh, fixtureSummary, fixturesByType, lampsByType, totalFixtures, totalKwh, type Slice } from "@/domain/rules";

export interface ChartImages {
  fixtures?: Uint8Array;
  lamps?: Uint8Array;
}

/** Loaded only when someone exports, so the app itself stays quick to open. */
async function newWorkbook(): Promise<Workbook> {
  const mod = await import("exceljs");
  const ExcelJS = (mod as unknown as { default?: typeof mod }).default ?? mod;
  const wb = new ExcelJS.Workbook();
  wb.creator = "Lumos";
  wb.created = new Date();
  return wb;
}

const dateOnly = (ts: string) => ts.slice(0, 10);

const ENTRY_COLUMNS: { header: string; width: number; value: (e: Entry) => string | number | null; numFmt?: string }[] = [
  { header: "General Location", width: 22, value: (e) => e.generalLocation },
  { header: "Specific Location", width: 22, value: (e) => e.specificLocation },
  { header: "Fixture Summary", width: 22, value: (e) => fixtureSummary(e) },
  { header: "Fixture Type", width: 20, value: (e) => e.fixtureType },
  { header: "Fixture Size", width: 11, value: (e) => e.fixtureSize },
  { header: "Lamp Count", width: 11, value: (e) => e.lampCount },
  { header: "Lamp Type", width: 10, value: (e) => e.lampType },
  { header: "Lamp Wattage", width: 13, value: (e) => e.lampWattage },
  { header: "Quantity", width: 10, value: (e) => e.quantity },
  { header: "Fixture Height (ft)", width: 17, value: (e) => e.fixtureHeight },
  { header: "Ceiling Type", width: 12, value: (e) => e.ceilingType },
  { header: "Controls", width: 20, value: (e) => e.controls },
  { header: "Mounting Type", width: 18, value: (e) => e.mountingType },
  { header: "Burn Hours", width: 11, value: (e) => e.burnHours, numFmt: "#,##0" },
  { header: "kWh Usage", width: 12, value: (e) => entryKwh(e), numFmt: "#,##0.0" },
  { header: "Photos", width: 40, value: (e) => e.photos.join("; ") },
  { header: "Notes", width: 40, value: (e) => e.notes },
  { header: "Entry Date", width: 12, value: (e) => dateOnly(e.createdAt) },
];

const HEADER_FILL = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1D4ED8" } } as const;

function styleHeader(ws: Worksheet, rowNumber: number) {
  const row = ws.getRow(rowNumber);
  row.font = { bold: true, color: { argb: "FFFFFFFF" } };
  row.eachCell((c) => {
    c.fill = HEADER_FILL;
    c.alignment = { vertical: "middle", wrapText: true };
  });
  row.height = 22;
}

/** Writes the entry table starting at a row; returns the last row used. */
function writeEntryTable(ws: Worksheet, startRow: number, entries: Entry[], lead: { header: string; width: number; value: (e: Entry) => string }[] = []) {
  const cols = [...lead, ...ENTRY_COLUMNS];
  cols.forEach((c, i) => (ws.getColumn(i + 1).width = c.width));
  ws.getRow(startRow).values = cols.map((c) => c.header);
  styleHeader(ws, startRow);
  entries.forEach((e, r) => {
    const row = ws.getRow(startRow + 1 + r);
    row.values = cols.map((c) => c.value(e) ?? null);
    cols.forEach((c, i) => {
      if ("numFmt" in c && c.numFmt) row.getCell(i + 1).numFmt = c.numFmt;
    });
  });
  const last = startRow + entries.length;
  ws.views = [{ state: "frozen", ySplit: startRow }];
  if (entries.length) ws.autoFilter = { from: { row: startRow, column: 1 }, to: { row: last, column: cols.length } };
  // Totals row
  const totals = ws.getRow(last + 1);
  const qtyCol = cols.findIndex((c) => c.header === "Quantity") + 1;
  const kwhCol = cols.findIndex((c) => c.header === "kWh Usage") + 1;
  totals.getCell(1).value = "Total";
  totals.getCell(qtyCol).value = totalFixtures(entries);
  totals.getCell(kwhCol).value = totalKwh(entries);
  totals.getCell(kwhCol).numFmt = "#,##0.0";
  totals.font = { bold: true };
  return last + 1;
}

function writeBreakdown(ws: Worksheet, startRow: number, title: string, label: string, data: Slice[]) {
  ws.getCell(startRow, 1).value = title;
  ws.getCell(startRow, 1).font = { bold: true, size: 13 };
  ws.getRow(startRow + 1).values = [label, "Count", "Percent"];
  styleHeader(ws, startRow + 1);
  const total = data.reduce((s, d) => s + d.value, 0);
  data.forEach((d, i) => {
    const row = ws.getRow(startRow + 2 + i);
    row.values = [d.label, d.value, total ? d.value / total : 0];
    row.getCell(3).numFmt = "0.0%";
  });
  const t = ws.getRow(startRow + 2 + data.length);
  t.values = ["Total", total, total ? 1 : 0];
  t.getCell(3).numFmt = "0.0%";
  t.font = { bold: true };
  return startRow + 2 + data.length;
}

/** One audit: an Entries sheet and a Summary sheet with both charts. Follows whatever entries are passed (e.g. filtered). */
export async function buildSiteWorkbook(site: Site, entries: Entry[], opts: { filterNote?: string; charts?: ChartImages } = {}) {
  const wb = await newWorkbook();
  const ws = wb.addWorksheet("Entries");
  ws.getCell("A1").value = `Lighting Audit: ${site.name}`;
  ws.getCell("A1").font = { bold: true, size: 16 };
  ws.getCell("A2").value =
    `Created ${dateOnly(site.createdAt)} · ${site.status} · ${entries.length} ${entries.length === 1 ? "entry" : "entries"} · ` +
    `${totalFixtures(entries).toLocaleString("en-US")} fixtures · ${totalKwh(entries).toLocaleString("en-US", { maximumFractionDigits: 1 })} kWh per year`;
  if (opts.filterNote) {
    ws.getCell("A3").value = `Filtered: ${opts.filterNote}`;
    ws.getCell("A3").font = { italic: true };
  }
  writeEntryTable(ws, 5, entries);

  const sum = wb.addWorksheet("Summary");
  sum.getColumn(1).width = 26;
  sum.getColumn(2).width = 10;
  sum.getColumn(3).width = 10;
  sum.getCell("A1").value = `Summary: ${site.name}`;
  sum.getCell("A1").font = { bold: true, size: 16 };
  const facts: [string, string | number][] = [
    ["Status", site.status],
    ["Created", dateOnly(site.createdAt)],
    ["Entries", entries.length],
    ["Fixtures", totalFixtures(entries)],
    ["Total kWh per year", Math.round(totalKwh(entries) * 10) / 10],
  ];
  if (site.defaultBurnHours != null) facts.push(["Default burn hours", site.defaultBurnHours]);
  if (opts.filterNote) facts.push(["Filtered", opts.filterNote]);
  facts.forEach(([k, v], i) => {
    sum.getCell(3 + i, 1).value = k;
    sum.getCell(3 + i, 1).font = { bold: true };
    sum.getCell(3 + i, 2).value = v;
  });
  let row = 3 + facts.length + 1;
  const fixStart = row;
  row = writeBreakdown(sum, row, "Fixtures by Type", "Fixture Type", fixturesByType(entries)) + 2;
  const lampStart = row;
  writeBreakdown(sum, row, "Lamps by Type (quantity × lamps per fixture)", "Lamp Type", lampsByType(entries));

  const place = (png: Uint8Array | undefined, topRow: number) => {
    if (!png) return;
    // exceljs's types ask for a Node Buffer; a Uint8Array works the same at runtime.
    const id = wb.addImage({ buffer: png as never, extension: "png" });
    sum.addImage(id, { tl: { col: 4.2, row: topRow - 1 }, ext: { width: 520, height: 260 } });
  };
  place(opts.charts?.fixtures, fixStart);
  place(opts.charts?.lamps, Math.max(lampStart, fixStart + 15));

  return new Uint8Array(await wb.xlsx.writeBuffer());
}

/** Every audit: one row per entry with the site's name, status and date, plus a Sites sheet. */
export async function buildAllWorkbook(sites: Site[], entries: Entry[]) {
  const wb = await newWorkbook();
  const byId = new Map(sites.map((s) => [s.id, s]));
  const ws = wb.addWorksheet("All Entries");
  writeEntryTable(ws, 1, entries, [
    { header: "Site Name", width: 26, value: (e) => byId.get(e.siteId)?.name ?? "" },
    { header: "Site Status", width: 12, value: (e) => byId.get(e.siteId)?.status ?? "" },
    { header: "Site Created", width: 12, value: (e) => dateOnly(byId.get(e.siteId)?.createdAt ?? "") },
  ]);

  const ss = wb.addWorksheet("Sites");
  const cols = [
    ["Site Name", 30],
    ["Status", 12],
    ["Created", 12],
    ["Entries", 10],
    ["Fixtures", 10],
    ["kWh per year", 14],
  ] as const;
  cols.forEach(([, w], i) => (ss.getColumn(i + 1).width = w));
  ss.getRow(1).values = cols.map(([h]) => h);
  styleHeader(ss, 1);
  sites.forEach((s, i) => {
    const list = entries.filter((e) => e.siteId === s.id);
    const row = ss.getRow(2 + i);
    row.values = [s.name, s.status, dateOnly(s.createdAt), list.length, totalFixtures(list), totalKwh(list)];
    row.getCell(6).numFmt = "#,##0.0";
  });
  ss.views = [{ state: "frozen", ySplit: 1 }];
  return new Uint8Array(await wb.xlsx.writeBuffer());
}
