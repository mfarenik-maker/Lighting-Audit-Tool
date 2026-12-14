// The shape of Lumos's data file (lighting-audits.json) and helpers to create and read it.

export const SCHEMA_VERSION = 1;
export const DATA_FILE = "lighting-audits.json";

export type SiteStatus = "In Progress" | "Complete";

export interface Site {
  id: string;
  name: string;
  status: SiteStatus;
  /** Pre-fills Burn Hours on new entries for this site. */
  defaultBurnHours: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface Entry {
  id: string;
  siteId: string;
  generalLocation: string;
  specificLocation: string;
  fixtureType: string;
  fixtureSize: string;
  quantity: number | null;
  fixtureHeight: number | null;
  lampCount: number | null;
  lampType: string;
  lampWattage: number | null;
  burnHours: number | null;
  ceilingType: string;
  mountingType: string;
  controls: string;
  notes: string;
  /** File names relative to the data folder, e.g. "photos/abc.jpg". */
  photos: string[];
  createdAt: string;
  updatedAt: string;
}

/** The fields a person fills in on the entry form. */
export type EntryFields = Omit<Entry, "id" | "siteId" | "createdAt" | "updatedAt">;

export interface AuditData {
  app: "Lumos";
  schemaVersion: number;
  sites: Site[];
  entries: Entry[];
}

export function emptyData(): AuditData {
  return { app: "Lumos", schemaVersion: SCHEMA_VERSION, sites: [], entries: [] };
}

export function newId(): string {
  return crypto.randomUUID();
}

const pad = (n: number, len = 2) => String(Math.trunc(Math.abs(n))).padStart(len, "0");

/**
 * The device's local time with its UTC offset, e.g. "2026-12-14T16:45:00-08:00".
 * (The old app used UTC, so evening entries got tomorrow's date.)
 */
export function localTimestamp(d = new Date()): string {
  const off = -d.getTimezoneOffset();
  const sign = off >= 0 ? "+" : "-";
  return (
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` +
    `T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}` +
    `${sign}${pad(off / 60)}:${pad(off % 60)}`
  );
}

/** "YYYY-MM-DD" in local time. */
export function localDate(d = new Date()): string {
  return localTimestamp(d).slice(0, 10);
}

export function blankEntryFields(): EntryFields {
  return {
    generalLocation: "",
    specificLocation: "",
    fixtureType: "",
    fixtureSize: "",
    quantity: null,
    fixtureHeight: null,
    lampCount: null,
    lampType: "",
    lampWattage: null,
    burnHours: null,
    ceilingType: "",
    mountingType: "",
    controls: "",
    notes: "",
    photos: [],
  };
}

// ---------- Reading a data file ----------

export class DataFileError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DataFileError";
  }
}

/** Turns "25.5", 25.5, "" or junk into a number or null. Keeps decimals. */
export function toNumber(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v === "string" && v.trim() !== "") {
    const n = Number(v.trim());
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

const str = (v: unknown) => (typeof v === "string" ? v : v == null ? "" : String(v));

function normalizeSite(raw: Record<string, unknown>): Site {
  if (!raw || typeof raw !== "object" || !raw.id) throw new DataFileError("A site in the data file has no id.");
  const now = localTimestamp();
  return {
    id: str(raw.id),
    name: str(raw.name),
    status: raw.status === "Complete" ? "Complete" : "In Progress",
    defaultBurnHours: toNumber(raw.defaultBurnHours),
    createdAt: str(raw.createdAt) || now,
    updatedAt: str(raw.updatedAt) || str(raw.createdAt) || now,
  };
}

function normalizeEntry(raw: Record<string, unknown>): Entry {
  if (!raw || typeof raw !== "object" || !raw.id || !raw.siteId) throw new DataFileError("An entry in the data file has no id or site.");
  const now = localTimestamp();
  return {
    id: str(raw.id),
    siteId: str(raw.siteId),
    generalLocation: str(raw.generalLocation),
    specificLocation: str(raw.specificLocation),
    fixtureType: str(raw.fixtureType),
    fixtureSize: str(raw.fixtureSize),
    quantity: toNumber(raw.quantity),
    fixtureHeight: toNumber(raw.fixtureHeight),
    lampCount: toNumber(raw.lampCount),
    lampType: str(raw.lampType),
    lampWattage: toNumber(raw.lampWattage),
    burnHours: toNumber(raw.burnHours),
    ceilingType: str(raw.ceilingType),
    mountingType: str(raw.mountingType),
    controls: str(raw.controls),
    notes: str(raw.notes),
    photos: Array.isArray(raw.photos) ? raw.photos.map(str).filter(Boolean) : [],
    createdAt: str(raw.createdAt) || now,
    updatedAt: str(raw.updatedAt) || str(raw.createdAt) || now,
  };
}

/** Reads the text of a data file, checks it, and fills in anything missing. */
export function parseAuditData(text: string): AuditData {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new DataFileError("The data file is damaged (it isn't valid JSON).");
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new DataFileError("The data file isn't in the expected format.");
  }
  const obj = raw as Record<string, unknown>;
  const version = toNumber(obj.schemaVersion);
  if (version == null) throw new DataFileError("This doesn't look like a Lumos data file.");
  if (version > SCHEMA_VERSION) {
    throw new DataFileError("This data file was made by a newer version of Lumos. Update the app, then try again.");
  }
  // Future schema upgrades go here: if (version < 2) { ...migrate... }
  const sites = Array.isArray(obj.sites) ? obj.sites.map((s) => normalizeSite(s as Record<string, unknown>)) : [];
  const siteIds = new Set(sites.map((s) => s.id));
  const entries = Array.isArray(obj.entries)
    ? obj.entries.map((e) => normalizeEntry(e as Record<string, unknown>)).filter((e) => siteIds.has(e.siteId))
    : [];
  return { app: "Lumos", schemaVersion: SCHEMA_VERSION, sites, entries };
}

export function serializeAuditData(data: AuditData): string {
  return JSON.stringify(data, null, 2);
}
