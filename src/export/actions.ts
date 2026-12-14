// What the Export buttons do in the browser: build the file and download it.
import type { AuditData, Entry, Site } from "@/domain/model";
import { localDate } from "@/domain/model";
import { fixturesByType, lampsByType, FILTER_FIELDS, type EntryFilters } from "@/domain/rules";
import { buildAuditPackage } from "@/domain/auditPackage";
import type { DataStore } from "@/storage/dataStore";
import { downloadBytes, downloadText, entriesToCsv, safeFileName } from "@/lib/csv";
import { donutPng, FIXTURE_COLORS, LAMP_COLORS } from "./chartImage";

const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

const FILTER_LABELS: Record<(typeof FILTER_FIELDS)[number], string> = {
  generalLocation: "General Location",
  fixtureType: "Fixture Type",
  lampType: "Lamp Type",
  mountingType: "Mounting Type",
  ceilingType: "Ceiling Type",
};

/** e.g. `Search "aisle" · Lamp Type: LED`, or "" when nothing is filtered. */
export function describeFilters(f: EntryFilters): string {
  const parts: string[] = [];
  if (f.search.trim()) parts.push(`Search "${f.search.trim()}"`);
  for (const k of FILTER_FIELDS) if (f[k]) parts.push(`${FILTER_LABELS[k]}: ${f[k]}`);
  return parts.join(" · ");
}

export async function exportSiteXlsx(site: Site, entries: Entry[], filters: EntryFilters) {
  const { buildSiteWorkbook } = await import("./workbooks");
  const note = describeFilters(filters);
  const charts = {
    fixtures: await donutPng("Fixtures by Type", fixturesByType(entries), FIXTURE_COLORS),
    lamps: await donutPng("Lamps by Type", lampsByType(entries), LAMP_COLORS),
  };
  const bytes = await buildSiteWorkbook(site, entries, { filterNote: note || undefined, charts });
  downloadBytes(bytes, `${safeFileName(site.name)}${note ? "-filtered" : ""}-${localDate()}.xlsx`, XLSX);
}

export function exportSiteCsv(sites: Site[], site: Site, entries: Entry[], filtered: boolean) {
  downloadText(entriesToCsv(sites, entries), `${safeFileName(site.name)}${filtered ? "-filtered" : ""}-${localDate()}.csv`);
}

export async function exportAllXlsx(data: AuditData) {
  const { buildAllWorkbook } = await import("./workbooks");
  downloadBytes(await buildAllWorkbook(data.sites, data.entries), `all-lighting-audits-${localDate()}.xlsx`, XLSX);
}

export function exportAllCsv(data: AuditData) {
  downloadText(entriesToCsv(data.sites, data.entries), `all-lighting-audits-${localDate()}.csv`);
}

/** Returns the photos that couldn't be found (they're left out of the package). */
export async function exportAuditPackage(data: AuditData, site: Site, store: DataStore) {
  const { zip, missingPhotos } = await buildAuditPackage(data, site.id, async (p) => {
    const b = await store.readPhoto(p).catch(() => null);
    return b ? new Uint8Array(await b.arrayBuffer()) : null;
  });
  downloadBytes(zip, `${safeFileName(site.name)}-lumos-audit-${localDate()}.zip`, "application/zip");
  return missingPhotos;
}
