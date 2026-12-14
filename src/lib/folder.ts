// Phase 0 test helpers for the "data folder" (File System Access API).
// The real storage layer comes in Phase 1; this only proves the approach works.
import { get, set, del } from "idb-keyval";

const HANDLE_KEY = "lumos-test-folder";
const TEST_FILE = "lumos-test.json";

export type FolderKind = "local" | "onedrive";
export interface SavedFolder {
  handle: FileSystemDirectoryHandle;
  kind: FolderKind;
}

export const folderFeatureAvailable = () => typeof window !== "undefined" && "showDirectoryPicker" in window;

export async function pickFolder(kind: FolderKind): Promise<SavedFolder> {
  const handle = await window.showDirectoryPicker({ id: `lumos-${kind}`, mode: "readwrite", startIn: "documents" });
  const saved = { handle, kind };
  await set(HANDLE_KEY, saved);
  return saved;
}

export async function loadSavedFolder(): Promise<SavedFolder | undefined> {
  return get<SavedFolder>(HANDLE_KEY);
}

export async function forgetFolder() {
  await del(HANDLE_KEY);
}

export async function permissionState(handle: FileSystemDirectoryHandle) {
  return handle.queryPermission({ mode: "readwrite" });
}

export async function askPermission(handle: FileSystemDirectoryHandle) {
  return handle.requestPermission({ mode: "readwrite" });
}

export interface TestRecord {
  app: "Lumos";
  note: string;
  saveCount: number;
  lastSaved: string;
}

export async function readTestRecord(dir: FileSystemDirectoryHandle): Promise<TestRecord | null> {
  try {
    const fh = await dir.getFileHandle(TEST_FILE);
    const file = await fh.getFile();
    return JSON.parse(await file.text()) as TestRecord;
  } catch (e) {
    if ((e as DOMException).name === "NotFoundError") return null;
    throw e;
  }
}

/** Saves the test record, then reads it back to confirm it really landed on disk. */
export async function saveTestRecord(dir: FileSystemDirectoryHandle): Promise<TestRecord> {
  const previous = await readTestRecord(dir);
  const record: TestRecord = {
    app: "Lumos",
    note: "Test file from the Lumos Phase 0 check. Safe to delete.",
    saveCount: (previous?.saveCount ?? 0) + 1,
    lastSaved: new Date().toLocaleString(),
  };
  const fh = await dir.getFileHandle(TEST_FILE, { create: true });
  const w = await fh.createWritable();
  await w.write(JSON.stringify(record, null, 2));
  await w.close();
  const check = await readTestRecord(dir);
  if (!check || check.saveCount !== record.saveCount) throw new Error("Saved, but reading it back gave a different result.");
  return check;
}

export async function savePhoto(dir: FileSystemDirectoryHandle, blob: Blob): Promise<string> {
  const photos = await dir.getDirectoryHandle("photos", { create: true });
  const name = `test-photo-${Date.now()}.jpg`;
  const fh = await photos.getFileHandle(name, { create: true });
  const w = await fh.createWritable();
  await w.write(blob);
  await w.close();
  return `photos/${name}`;
}
