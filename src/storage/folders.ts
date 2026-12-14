// Remembers the data folder in use and recently used folders, on this device only (IndexedDB).
import { get, set } from "idb-keyval";

const KEY = "lumos-folders";
const MAX_RECENT = 5;

interface FolderMemory {
  current?: FileSystemDirectoryHandle;
  recent: FileSystemDirectoryHandle[];
}

async function load(): Promise<FolderMemory> {
  return (await get<FolderMemory>(KEY)) ?? { recent: [] };
}

export const folderFeatureAvailable = () => typeof window !== "undefined" && "showDirectoryPicker" in window;

/** Opens the Windows folder picker. Throws AbortError if the person closes it. */
export function pickFolder(): Promise<FileSystemDirectoryHandle> {
  return window.showDirectoryPicker({ id: "lumos-data", mode: "readwrite", startIn: "documents" });
}

export async function getCurrentFolder() {
  return (await load()).current;
}

export async function getRecentFolders() {
  return (await load()).recent;
}

/** Makes a folder the current one and puts it at the top of the recent list. */
export async function setCurrentFolder(handle: FileSystemDirectoryHandle) {
  const mem = await load();
  const others: FileSystemDirectoryHandle[] = [];
  for (const h of mem.recent) if (!(await h.isSameEntry(handle))) others.push(h);
  await set(KEY, { current: handle, recent: [handle, ...others].slice(0, MAX_RECENT) });
}

export async function forgetCurrentFolder() {
  const mem = await load();
  await set(KEY, { recent: mem.recent });
}

export async function removeRecentFolder(handle: FileSystemDirectoryHandle) {
  const mem = await load();
  const recent: FileSystemDirectoryHandle[] = [];
  for (const h of mem.recent) if (!(await h.isSameEntry(handle))) recent.push(h);
  const current = mem.current && (await mem.current.isSameEntry(handle)) ? undefined : mem.current;
  await set(KEY, { current, recent });
}

/**
 * Checks Lumos may still edit the folder. With ask: true it shows Edge's "Allow" prompt,
 * which needs a tap from the person (so call it from a button).
 */
export async function hasPermission(handle: FileSystemDirectoryHandle, ask = false): Promise<boolean> {
  if ((await handle.queryPermission({ mode: "readwrite" })) === "granted") return true;
  if (!ask) return false;
  return (await handle.requestPermission({ mode: "readwrite" })) === "granted";
}
