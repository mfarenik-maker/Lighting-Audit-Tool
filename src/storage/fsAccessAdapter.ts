// File access through the browser's folder feature (File System Access API), as tested in Phase 0.
import { splitPath, type FileInfo, type StorageAdapter } from "./adapter";

export class FsAccessAdapter implements StorageAdapter {
  constructor(readonly handle: FileSystemDirectoryHandle) {}

  get name() {
    return this.handle.name;
  }

  private async dir(dirs: string[], create: boolean): Promise<FileSystemDirectoryHandle | null> {
    let d = this.handle;
    for (const name of dirs) {
      try {
        d = await d.getDirectoryHandle(name, { create });
      } catch (e) {
        if (!create && (e as DOMException).name === "NotFoundError") return null;
        throw e;
      }
    }
    return d;
  }

  private async file(path: string): Promise<File | null> {
    const { dirs, file } = splitPath(path);
    const d = await this.dir(dirs, false);
    if (!d) return null;
    try {
      return await (await d.getFileHandle(file)).getFile();
    } catch (e) {
      const name = (e as DOMException).name;
      if (name === "NotFoundError" || name === "TypeMismatchError") return null;
      throw e;
    }
  }

  async stat(path: string): Promise<FileInfo | null> {
    const f = await this.file(path);
    return f ? { lastModified: f.lastModified, size: f.size } : null;
  }

  async readText(path: string) {
    const f = await this.file(path);
    return f ? f.text() : null;
  }

  async readBlob(path: string) {
    return this.file(path);
  }

  async write(path: string, data: string | Blob) {
    const { dirs, file } = splitPath(path);
    const d = (await this.dir(dirs, true))!;
    const fh = await d.getFileHandle(file, { create: true });
    // The browser writes to a temporary copy and only swaps it in on close(),
    // so a crash or dead battery mid-save leaves the old file untouched.
    const w = await fh.createWritable();
    try {
      await w.write(data);
      await w.close();
    } catch (e) {
      await w.abort().catch(() => {});
      throw e;
    }
  }

  async remove(path: string) {
    const { dirs, file } = splitPath(path);
    const d = await this.dir(dirs, false);
    if (!d) return;
    try {
      await d.removeEntry(file);
    } catch (e) {
      if ((e as DOMException).name !== "NotFoundError") throw e;
    }
  }

  async list(dir: string) {
    const d = await this.dir(dir.split("/").filter(Boolean), false);
    if (!d) return [];
    const names: string[] = [];
    for await (const [name, h] of d.entries()) if (h.kind === "file") names.push(name);
    return names.sort();
  }
}
