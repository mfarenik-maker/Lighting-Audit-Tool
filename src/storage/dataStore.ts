// Loads and saves the data folder: lighting-audits.json, photos/ and backups/.
import {
  DATA_FILE,
  emptyData,
  localDate,
  newId,
  parseAuditData,
  serializeAuditData,
  type AuditData,
} from "@/domain/model";
import type { StorageAdapter } from "./adapter";

export const PHOTOS_DIR = "photos";
export const BACKUPS_DIR = "backups";
export const BACKUPS_KEPT = 30;
const BACKUP_NAME = /^lighting-audits-\d{4}-\d{2}-\d{2}\.json$/;

/** The data file was changed by something else (e.g. OneDrive syncing another copy) since Lumos loaded it. */
export class ChangedElsewhereError extends Error {
  constructor() {
    super("The data file was changed outside Lumos since it was opened. Nothing was saved.");
    this.name = "ChangedElsewhereError";
  }
}

export class NoDataFileError extends Error {
  constructor(folder: string) {
    super(`There's no Lumos data file in "${folder}".`);
    this.name = "NoDataFileError";
  }
}

export class TargetHasDataError extends Error {
  constructor(folder: string) {
    super(`"${folder}" already has a Lumos data file.`);
    this.name = "TargetHasDataError";
  }
}

/** Errors that usually mean "file busy for a moment" (e.g. OneDrive uploading it). */
const BUSY_ERRORS = new Set(["NoModificationAllowedError", "InvalidStateError"]);

export interface StoreOptions {
  /** Waits between save retries, in ms. */
  retryDelays?: number[];
  sleep?: (ms: number) => Promise<void>;
  today?: () => string;
}

const defaultSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export class DataStore {
  private known: { lastModified: number; text: string };
  private queue: Promise<unknown> = Promise.resolve();
  private readonly retryDelays: number[];
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly today: () => string;

  private constructor(
    readonly adapter: StorageAdapter,
    private current: AuditData,
    lastModified: number,
    text: string,
    opts: StoreOptions,
  ) {
    this.known = { lastModified, text };
    this.retryDelays = opts.retryDelays ?? [250, 500, 1000, 2000];
    this.sleep = opts.sleep ?? defaultSleep;
    this.today = opts.today ?? (() => localDate());
  }

  /**
   * Opens a data folder. With create: true, an empty folder gets a new data file;
   * otherwise a folder with no data file throws NoDataFileError.
   */
  static async open(adapter: StorageAdapter, opts: StoreOptions & { create?: boolean } = {}) {
    let text = await adapter.readText(DATA_FILE);
    let created = false;
    if (text == null) {
      if (!opts.create) throw new NoDataFileError(adapter.name);
      text = serializeAuditData(emptyData());
      await adapter.write(DATA_FILE, text);
      created = true;
    }
    const data = parseAuditData(text);
    const info = await adapter.stat(DATA_FILE);
    return { store: new DataStore(adapter, data, info?.lastModified ?? 0, text, opts), created };
  }

  get data(): AuditData {
    return this.current;
  }

  /**
   * Saves the whole data set. Saves run one at a time, in order.
   * Throws ChangedElsewhereError if the file changed outside Lumos, unless overwrite is true.
   */
  save(next: AuditData, opts: { overwrite?: boolean } = {}): Promise<void> {
    const run = this.queue.then(() => this.doSave(next, opts.overwrite ?? false));
    this.queue = run.catch(() => {});
    return run;
  }

  private async doSave(next: AuditData, overwrite: boolean) {
    const text = serializeAuditData(next);
    const onDisk = await this.adapter.stat(DATA_FILE);
    let diskText: string | null = this.known.text;
    if (!onDisk || onDisk.lastModified !== this.known.lastModified) {
      // OneDrive can touch a file without changing it, so compare the contents before raising the alarm.
      diskText = await this.adapter.readText(DATA_FILE);
      if (diskText !== this.known.text && !overwrite) throw new ChangedElsewhereError();
    }
    if (diskText != null) await this.backupOncePerDay(diskText);
    await this.withRetry(() => this.adapter.write(DATA_FILE, text));
    const info = await this.adapter.stat(DATA_FILE);
    this.known = { lastModified: info?.lastModified ?? 0, text };
    this.current = next;
  }

  /** Re-reads the data file from disk (e.g. to use the other version after a "changed elsewhere" warning). */
  async reload(): Promise<AuditData> {
    const text = await this.adapter.readText(DATA_FILE);
    if (text == null) throw new NoDataFileError(this.adapter.name);
    this.current = parseAuditData(text);
    const info = await this.adapter.stat(DATA_FILE);
    this.known = { lastModified: info?.lastModified ?? 0, text };
    return this.current;
  }

  private async withRetry(fn: () => Promise<void>) {
    for (let attempt = 0; ; attempt++) {
      try {
        return await fn();
      } catch (e) {
        const name = (e as { name?: string }).name ?? "";
        if (!BUSY_ERRORS.has(name) || attempt >= this.retryDelays.length) throw e;
        await this.sleep(this.retryDelays[attempt]);
      }
    }
  }

  /** Before the first save of each day, keep a copy of the file as it was. Keeps the newest 30. */
  private async backupOncePerDay(previousText: string) {
    const name = `${BACKUPS_DIR}/lighting-audits-${this.today()}.json`;
    if (await this.adapter.stat(name)) return;
    await this.withRetry(() => this.adapter.write(name, previousText));
    const all = (await this.adapter.list(BACKUPS_DIR)).filter((n) => BACKUP_NAME.test(n));
    for (const old of all.sort().slice(0, Math.max(0, all.length - BACKUPS_KEPT))) {
      await this.adapter.remove(`${BACKUPS_DIR}/${old}`);
    }
  }

  /** Backup file names, newest first. */
  async listBackups(): Promise<string[]> {
    return (await this.adapter.list(BACKUPS_DIR)).filter((n) => BACKUP_NAME.test(n)).sort().reverse();
  }

  // ---------- Photos ----------

  /** Saves a photo file and returns its path to store on the entry. */
  async savePhoto(blob: Blob, entryId: string): Promise<string> {
    const path = `${PHOTOS_DIR}/${entryId}-${newId().slice(0, 8)}.jpg`;
    await this.withRetry(() => this.adapter.write(path, blob));
    return path;
  }

  readPhoto(path: string) {
    return this.adapter.readBlob(path);
  }

  async deletePhotos(paths: string[]) {
    for (const p of paths) await this.adapter.remove(p);
  }
}

/**
 * Copies the data file, photos and backups to another folder, checks the copy, and opens it there.
 * The original folder is left as it was.
 */
export async function moveData(
  from: StorageAdapter,
  to: StorageAdapter,
  opts: StoreOptions & { overwrite?: boolean } = {},
): Promise<DataStore> {
  if (!opts.overwrite && (await to.stat(DATA_FILE))) throw new TargetHasDataError(to.name);
  const text = await from.readText(DATA_FILE);
  if (text == null) throw new NoDataFileError(from.name);
  parseAuditData(text); // don't copy a damaged file
  for (const dir of [PHOTOS_DIR, BACKUPS_DIR]) {
    for (const name of await from.list(dir)) {
      const blob = await from.readBlob(`${dir}/${name}`);
      if (blob) await to.write(`${dir}/${name}`, blob);
    }
  }
  await to.write(DATA_FILE, text);
  if ((await to.readText(DATA_FILE)) !== text) throw new Error("The copy of the data file didn't match. Your original is untouched.");
  return (await DataStore.open(to, opts)).store;
}
