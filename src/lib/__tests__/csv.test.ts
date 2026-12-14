import { describe, expect, it } from "vitest";
import { blankEntryFields, type Entry, type Site } from "@/domain/model";
import { entriesToCsv, safeFileName } from "../csv";
import { formatDate, numText, parseNum } from "../format";

const site: Site = {
  id: "s1",
  name: "Plant A",
  status: "Complete",
  defaultBurnHours: null,
  createdAt: "2026-12-14T23:30:00-08:00",
  updatedAt: "2026-12-14T23:30:00-08:00",
};
const entry = (over: Partial<Entry> = {}): Entry => ({
  ...blankEntryFields(),
  id: "e1",
  siteId: "s1",
  createdAt: site.createdAt,
  updatedAt: site.createdAt,
  ...over,
});

/** Splits CSV text into rows of cells, understanding quotes (a mini parser, so the tests check real structure). */
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') (cur += '"'), i++;
      else if (c === '"') q = false;
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === ",") (row.push(cur), (cur = ""));
    else if (c === "\r" && text[i + 1] === "\n") (row.push(cur), rows.push(row), (row = []), (cur = ""), i++);
    else cur += c;
  }
  row.push(cur);
  rows.push(row);
  return rows;
}

describe("CSV export", () => {
  it("starts with a BOM so Excel reads accents, and uses CRLF between rows", () => {
    const csv = entriesToCsv([site], [entry({ notes: "café" })]);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv.split("\r\n")).toHaveLength(2);
    expect(csv).toContain("café");
  });

  it("has a header row only when there are no entries", () => {
    const rows = parseCsv(entriesToCsv([site], []).slice(1));
    expect(rows).toHaveLength(1);
    expect(rows[0][0]).toBe("Site Name");
    expect(rows[0]).toHaveLength(20);
  });

  it("keeps commas, quotes and line breaks inside one cell", () => {
    const nasty = 'Aisle 3, "north" end\nsecond line\r\nthird';
    const csv = entriesToCsv([site], [entry({ notes: nasty, generalLocation: 'a,b' })]);
    const rows = parseCsv(csv.slice(1));
    expect(rows).toHaveLength(2);
    expect(rows[1]).toHaveLength(20);
    expect(rows[1][3]).toBe("a,b");
    expect(rows[1][19]).toBe(nasty);
  });

  it("writes site info, numbers (decimals kept) and kWh to one decimal", () => {
    const csv = entriesToCsv(
      [site],
      [entry({ quantity: 3, lampCount: 2, lampWattage: 10.25, burnHours: 2000, fixtureHeight: 12.5, photos: ["photos/a.jpg", "photos/b.jpg"] })],
    );
    const [header, row] = parseCsv(csv.slice(1));
    const get = (name: string) => row[header.indexOf(name)];
    expect(get("Site Name")).toBe("Plant A");
    expect(get("Site Status")).toBe("Complete");
    expect(get("Site Created")).toBe("2026-12-14"); // local date, not shifted to UTC
    expect(get("Lamp Wattage")).toBe("10.25");
    expect(get("Fixture Height")).toBe("12.5");
    expect(get("kWh Usage")).toBe("123.0");
    expect(get("Photos")).toBe("photos/a.jpg; photos/b.jpg");
  });

  it("leaves kWh and numbers blank when missing, and zero stays zero", () => {
    const [header, row] = parseCsv(entriesToCsv([site], [entry({ quantity: 0, lampCount: 1, lampWattage: 32, burnHours: null })]).slice(1));
    expect(row[header.indexOf("kWh Usage")]).toBe("");
    expect(row[header.indexOf("Burn Hours")]).toBe("");
    expect(row[header.indexOf("Quantity")]).toBe("0");
    const [, zero] = parseCsv(entriesToCsv([site], [entry({ quantity: 0, lampCount: 1, lampWattage: 32, burnHours: 100 })]).slice(1));
    expect(zero[header.indexOf("kWh Usage")]).toBe("0.0");
  });

  it("leaves site columns blank for an entry whose site is unknown", () => {
    const [, row] = parseCsv(entriesToCsv([], [entry()]).slice(1));
    expect(row.slice(0, 3)).toEqual(["", "", ""]);
  });
});

describe("safeFileName", () => {
  it("replaces characters Windows doesn't allow", () => {
    expect(safeFileName('Plant: A/B "north"?')).toBe("Plant- A-B -north" + "-");
  });
  it("falls back to 'audit' when nothing usable is left", () => {
    expect(safeFileName("   ")).toBe("audit");
    expect(safeFileName("")).toBe("audit");
  });
});

describe("format helpers", () => {
  it("formats a stored date as recorded, not shifted by time zone", () => {
    expect(formatDate("2026-12-14T23:59:00-08:00")).toBe("Dec 14, 2026");
    expect(formatDate("2026-01-01T00:00:00+13:00")).toBe("Jan 1, 2026");
  });
  it("returns junk dates unchanged", () => {
    expect(formatDate("not a date")).toBe("not a date");
  });
  it("parses text boxes into numbers, keeping decimals", () => {
    expect(parseNum("25.5")).toBe(25.5);
    expect(parseNum("0")).toBe(0);
    expect(parseNum("  ")).toBeNull();
    expect(parseNum("abc")).toBeNull();
    expect(parseNum("")).toBeNull();
  });
  it("shows numbers as text", () => {
    expect(numText(null)).toBe("");
    expect(numText(0)).toBe("0");
    expect(numText(10.5)).toBe("10.5");
  });
});
