// An in-memory folder, used by the automated tests.
import { splitPath, type FileInfo, type StorageAdapter } from "./adapter";

interface MemFile {
  data: string | Blob;
  lastModified: number;
}

export class MemoryAdapter implements StorageAdapter {
  readonly files = new Map<string, MemFile>();
  private clock = 1_000;
  /** Tests can make the next N writes fail with this error name (e.g. a OneDrive lock). */
  failNextWrites = 0;
  failWith = "NoModificationAllowedError";
  writeCount = 0;

  constructor(readonly name = "Memory") {}

  private norm(path: string) {
    const { dirs, file } = splitPath(path);
    return [...dirs, file].join("/");
  }

  /** Simulates another program (e.g. OneDrive sync) changing a file. */
  touchExternally(path: string, data: string | Blob) {
    this.files.set(this.norm(path), { data, lastModified: ++this.clock });
  }

  async stat(path: string): Promise<FileInfo | null> {
    const f = this.files.get(this.norm(path));
    if (!f) return null;
    const size = typeof f.data === "string" ? new TextEncoder().encode(f.data).length : f.data.size;
    return { lastModified: f.lastModified, size };
  }

  async readText(path: string) {
    const f = this.files.get(this.norm(path));
    if (!f) return null;
    return typeof f.data === "string" ? f.data : f.data.text();
  }

  async readBlob(path: string) {
    const f = this.files.get(this.norm(path));
    if (!f) return null;
    return typeof f.data === "string" ? new Blob([f.data]) : f.data;
  }

  async write(path: string, data: string | Blob) {
    this.writeCount++;
    if (this.failNextWrites > 0) {
      this.failNextWrites--;
      throw new DOMException("File is busy", this.failWith);
    }
    this.files.set(this.norm(path), { data, lastModified: ++this.clock });
  }

  async remove(path: string) {
    this.files.delete(this.norm(path));
  }

  async list(dir: string) {
    const prefix = dir.split("/").filter(Boolean).join("/") + "/";
    return [...this.files.keys()]
      .filter((k) => k.startsWith(prefix) && !k.slice(prefix.length).includes("/"))
      .map((k) => k.slice(prefix.length))
      .sort();
  }
}
