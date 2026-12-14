// The "swappable piece" for file access. The web app uses the browser's folder feature;
// tests use an in-memory folder; a Windows-program version could plug in its own.
// Paths are relative to the data folder and use "/" (e.g. "photos/abc.jpg").

export interface FileInfo {
  /** Last-modified time in milliseconds. */
  lastModified: number;
  size: number;
}

export interface StorageAdapter {
  /** A display name for the folder. */
  readonly name: string;
  /** File info, or null if the file doesn't exist. */
  stat(path: string): Promise<FileInfo | null>;
  readText(path: string): Promise<string | null>;
  readBlob(path: string): Promise<Blob | null>;
  /** Writes a whole file safely: the old file stays intact until the new one is complete. Creates folders as needed. */
  write(path: string, data: string | Blob): Promise<void>;
  /** Deletes a file. No error if it's already gone. */
  remove(path: string): Promise<void>;
  /** File names (not folders) directly inside a folder. Empty if the folder doesn't exist. */
  list(dir: string): Promise<string[]>;
}

export function splitPath(path: string): { dirs: string[]; file: string } {
  const parts = path.split("/").filter(Boolean);
  const file = parts.pop();
  if (!file) throw new Error(`Bad path: "${path}"`);
  return { dirs: parts, file };
}
