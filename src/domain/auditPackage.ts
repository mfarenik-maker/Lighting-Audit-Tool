// "Audit package": one audit and its photos in a single .zip, to share with a coworker or move between folders.
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { newId, parseAuditData, SCHEMA_VERSION, type AuditData, type Entry, type Site } from "./model";
import { entriesForSite, findSite } from "./ops";

const MANIFEST = "lumos-audit.json";

export class PackageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PackageError";
  }
}

/** Builds the .zip. readPhoto returns a photo's bytes (or null if the file is missing). */
export async function buildAuditPackage(
  data: AuditData,
  siteId: string,
  readPhoto: (path: string) => Promise<Uint8Array | null>,
): Promise<{ zip: Uint8Array; missingPhotos: string[] }> {
  const site = findSite(data, siteId);
  if (!site) throw new PackageError("That audit no longer exists.");
  const entries = entriesForSite(data, siteId);
  const files: Record<string, Uint8Array> = {};
  const missingPhotos: string[] = [];
  for (const p of entries.flatMap((e) => e.photos)) {
    const bytes = await readPhoto(p);
    if (bytes) files[p] = bytes;
    else missingPhotos.push(p);
  }
  const manifest = { app: "Lumos", kind: "audit-package", schemaVersion: SCHEMA_VERSION, sites: [site], entries };
  files[MANIFEST] = strToU8(JSON.stringify(manifest, null, 2));
  // Photos are already compressed JPEGs, so store them without re-compressing.
  return { zip: zipSync(files, { level: 0 }), missingPhotos };
}

export interface ParsedPackage {
  site: Site;
  entries: Entry[];
  photos: Map<string, Uint8Array>;
}

export function parseAuditPackage(zip: Uint8Array): ParsedPackage {
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(zip);
  } catch {
    throw new PackageError("That file isn't a Lumos audit package (it couldn't be opened as a .zip).");
  }
  if (!files[MANIFEST]) throw new PackageError("That .zip isn't a Lumos audit package.");
  const parsed = parseAuditData(strFromU8(files[MANIFEST]));
  if (parsed.sites.length !== 1) throw new PackageError("The audit package should hold exactly one audit.");
  const photos = new Map<string, Uint8Array>();
  for (const [name, bytes] of Object.entries(files)) if (name.startsWith("photos/") && bytes.length) photos.set(name, bytes);
  return { site: parsed.sites[0], entries: parsed.entries, photos };
}

/**
 * Adds an imported audit. If its ids are already in use (e.g. importing the same package twice),
 * it gets new ids and "(copy)" after its name, so nothing existing is overwritten.
 * photoPathMap maps each photo path in the package to where it was saved in the data folder.
 */
export function mergeImportedAudit(data: AuditData, pkg: ParsedPackage, photoPathMap: Map<string, string>): { data: AuditData; site: Site } {
  const siteTaken = data.sites.some((s) => s.id === pkg.site.id);
  const entryIds = new Set(data.entries.map((e) => e.id));
  const clash = siteTaken || pkg.entries.some((e) => entryIds.has(e.id));
  const site: Site = clash ? { ...pkg.site, id: newId(), name: `${pkg.site.name} (copy)` } : { ...pkg.site };
  const entries = pkg.entries.map((e) => ({
    ...e,
    id: clash ? newId() : e.id,
    siteId: site.id,
    photos: e.photos.map((p) => photoPathMap.get(p)).filter((p): p is string => !!p),
  }));
  return { data: { ...data, sites: [...data.sites, site], entries: [...data.entries, ...entries] }, site };
}
