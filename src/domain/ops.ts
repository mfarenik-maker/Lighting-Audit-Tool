// Changes to the audit data. Each function returns a new AuditData and never edits the old one,
// so a whole change (like deleting a site and all its entries) is saved in one go.
import {
  blankEntryFields,
  localTimestamp,
  newId,
  type AuditData,
  type Entry,
  type EntryFields,
  type Site,
  type SiteStatus,
} from "./model";

export function entriesForSite(data: AuditData, siteId: string): Entry[] {
  return data.entries.filter((e) => e.siteId === siteId);
}

export function findSite(data: AuditData, siteId: string): Site | undefined {
  return data.sites.find((s) => s.id === siteId);
}

export function addSite(data: AuditData, name: string, defaultBurnHours: number | null = null): { data: AuditData; site: Site } {
  const now = localTimestamp();
  const site: Site = { id: newId(), name: name.trim(), status: "In Progress", defaultBurnHours, createdAt: now, updatedAt: now };
  return { data: { ...data, sites: [...data.sites, site] }, site };
}

export function updateSite(data: AuditData, siteId: string, changes: Partial<Pick<Site, "name" | "status" | "defaultBurnHours">>): AuditData {
  return {
    ...data,
    sites: data.sites.map((s) =>
      s.id === siteId
        ? { ...s, ...changes, ...(changes.name != null ? { name: changes.name.trim() } : {}), updatedAt: localTimestamp() }
        : s,
    ),
  };
}

export const renameSite = (data: AuditData, siteId: string, name: string) => updateSite(data, siteId, { name });
export const setSiteStatus = (data: AuditData, siteId: string, status: SiteStatus) => updateSite(data, siteId, { status });

/** Removes a site and all its entries. Returns the photo files that are no longer used, to clean up. */
export function deleteSite(data: AuditData, siteId: string): { data: AuditData; removedPhotos: string[] } {
  const removed = entriesForSite(data, siteId);
  return {
    data: { ...data, sites: data.sites.filter((s) => s.id !== siteId), entries: data.entries.filter((e) => e.siteId !== siteId) },
    removedPhotos: removed.flatMap((e) => e.photos),
  };
}

export function addEntry(data: AuditData, siteId: string, fields: EntryFields, id = newId()): { data: AuditData; entry: Entry } {
  if (!findSite(data, siteId)) throw new Error("That audit no longer exists.");
  const now = localTimestamp();
  const entry: Entry = { ...fields, photos: [...fields.photos], id, siteId, createdAt: now, updatedAt: now };
  return { data: { ...data, entries: [...data.entries, entry] }, entry };
}

export function updateEntry(data: AuditData, entryId: string, fields: Partial<EntryFields>): AuditData {
  return {
    ...data,
    entries: data.entries.map((e) => (e.id === entryId ? { ...e, ...fields, updatedAt: localTimestamp() } : e)),
  };
}

/** Removes an entry. Keep the returned entry and its position to offer Undo. */
export function deleteEntry(data: AuditData, entryId: string): { data: AuditData; removed?: Entry; index: number } {
  const index = data.entries.findIndex((e) => e.id === entryId);
  if (index < 0) return { data, index };
  const removed = data.entries[index];
  return { data: { ...data, entries: data.entries.filter((e) => e.id !== entryId) }, removed, index };
}

/** Puts a deleted entry back where it was (Undo). */
export function restoreEntry(data: AuditData, entry: Entry, index: number): AuditData {
  if (!findSite(data, entry.siteId) || data.entries.some((e) => e.id === entry.id)) return data;
  const entries = [...data.entries];
  entries.splice(Math.min(Math.max(index, 0), entries.length), 0, entry);
  return { ...data, entries };
}

/** The most recently created entry in a site, for "Copy from previous entry". */
export function previousEntry(data: AuditData, siteId: string): Entry | undefined {
  const list = entriesForSite(data, siteId);
  return list.reduce<Entry | undefined>((latest, e) => (!latest || Date.parse(e.createdAt) >= Date.parse(latest.createdAt) ? e : latest), undefined);
}

/** Form fields copied from an entry, without its photos. */
export function copyFields(from: Entry): EntryFields {
  const { id: _id, siteId: _s, createdAt: _c, updatedAt: _u, ...fields } = from;
  return { ...fields, photos: [] };
}

/** Blank form for a new entry, with the site's default burn hours filled in. */
export function newEntryFields(site: Site): EntryFields {
  return { ...blankEntryFields(), burnHours: site.defaultBurnHours };
}
