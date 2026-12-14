// CSV export (opens in Excel). The real .xlsx exports with charts come in Phase 4.
import type { Entry, Site } from "@/domain/model";
import { entryKwh, fixtureSummary } from "@/domain/rules";

const HEADERS = [
  "Site Name",
  "Site Status",
  "Site Created",
  "General Location",
  "Specific Location",
  "Fixture Summary",
  "Fixture Type",
  "Fixture Size",
  "Lamp Count",
  "Lamp Type",
  "Lamp Wattage",
  "Quantity",
  "Fixture Height",
  "Ceiling Type",
  "Controls",
  "Mounting Type",
  "Burn Hours",
  "kWh Usage",
  "Photos",
  "Notes",
];

const num = (n: number | null) => (n == null ? "" : String(n));
const cell = (v: string) => `"${v.replace(/"/g, '""')}"`;

export function entriesToCsv(sites: Site[], entries: Entry[]): string {
  const byId = new Map(sites.map((s) => [s.id, s]));
  const rows = entries.map((e) => {
    const s = byId.get(e.siteId);
    const kwh = entryKwh(e);
    return [
      s?.name ?? "",
      s?.status ?? "",
      s ? s.createdAt.slice(0, 10) : "",
      e.generalLocation,
      e.specificLocation,
      fixtureSummary(e),
      e.fixtureType,
      e.fixtureSize,
      num(e.lampCount),
      e.lampType,
      num(e.lampWattage),
      num(e.quantity),
      num(e.fixtureHeight),
      e.ceilingType,
      e.controls,
      e.mountingType,
      num(e.burnHours),
      kwh == null ? "" : kwh.toFixed(1),
      e.photos.join("; "),
      e.notes,
    ];
  });
  // The BOM makes Excel read accented characters correctly.
  return "\uFEFF" + [HEADERS, ...rows].map((r) => r.map(cell).join(",")).join("\r\n");
}

export function downloadText(text: string, fileName: string, type = "text/csv;charset=utf-8") {
  downloadBlob(new Blob([text], { type }), fileName);
}

export function downloadBytes(bytes: Uint8Array, fileName: string, type: string) {
  downloadBlob(new Blob([bytes as BlobPart], { type }), fileName);
}

function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const safeFileName = (s: string) => s.replace(/[\\/:*?"<>|]+/g, "-").trim() || "audit";
