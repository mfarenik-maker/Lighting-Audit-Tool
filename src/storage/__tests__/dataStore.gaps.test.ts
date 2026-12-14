// Extra Phase 5 tests for saving, backups, conflicts, retries, photos and moving data.
import { describe, expect, it } from "vitest";
import { DATA_FILE, emptyData, serializeAuditData } from "@/domain/model";
import { addSite } from "@/domain/ops";
import { MemoryAdapter } from "../memoryAdapter";
import { ChangedElsewhereError, DataStore, moveData, NoDataFileError, PHOTOS_DIR } from "../dataStore";

const fast = { sleep: async () => {}, retryDelays: [1, 1, 1, 1] };
const backupOf = (d: string) => `backups/lighting-audits-${d}.json`;

async function open(adapter = new MemoryAdapter(), today = () => "2026-12-14", extra = {}) {
  const { store } = await DataStore.open(adapter, { ...fast, create: true, today, ...extra });
  return { adapter, store };
}

describe("opening", () => {
  it("rejects a damaged data file instead of replacing it", async () => {
    const a = new MemoryAdapter();
    await a.write(DATA_FILE, "{nope");
    await expect(DataStore.open(a, { ...fast, create: true })).rejects.toThrow(/damaged/);
    expect(await a.readText(DATA_FILE)).toBe("{nope"); // not overwritten
  });
  it("rejects a data file from a newer Lumos", async () => {
    const a = new MemoryAdapter();
    await a.write(DATA_FILE, JSON.stringify({ schemaVersion: 99, sites: [] }));
    await expect(DataStore.open(a, fast)).rejects.toThrow(/newer version/);
  });
  it("doesn't touch an existing file when create is true", async () => {
    const a = new MemoryAdapter();
    const text = serializeAuditData(addSite(emptyData(), "Keep").data);
    await a.write(DATA_FILE, text);
    const { store, created } = await DataStore.open(a, { ...fast, create: true });
    expect(created).toBe(false);
    expect(store.data.sites[0].name).toBe("Keep");
    expect(await a.readText(DATA_FILE)).toBe(text);
  });
  it("does not write a backup just for opening", async () => {
    const { adapter } = await open();
    expect(await adapter.list("backups")).toEqual([]);
  });
});

describe("daily backups", () => {
  it("makes no new backup for later saves on the same day, even after reopening the app", async () => {
    const { adapter, store } = await open();
    await store.save(addSite(store.data, "A").data);
    const first = await adapter.readText(backupOf("2026-12-14"));
    const { store: again } = await open(adapter);
    await again.save(addSite(again.data, "B").data);
    expect(await adapter.readText(backupOf("2026-12-14"))).toBe(first);
    expect(await adapter.list("backups")).toHaveLength(1);
  });
  it("keeps exactly 30 after many days, dropping the oldest", async () => {
    const adapter = new MemoryAdapter();
    let day = 1;
    const today = () => `2026-${day <= 31 ? "01" : "02"}-${String(day <= 31 ? day : day - 31).padStart(2, "0")}`;
    const { store } = await open(adapter, today);
    for (; day <= 40; day++) await store.save(addSite(store.data, `S${day}`).data);
    const list = await store.listBackups();
    expect(list).toHaveLength(30);
    expect(list[0]).toBe("lighting-audits-2026-02-09.json");
    expect(list.at(-1)).toBe("lighting-audits-2026-01-11.json");
  });
  it("lists backups newest first and ignores other files", async () => {
    const { adapter, store } = await open();
    await adapter.write("backups/lighting-audits-2026-01-02.json", "{}");
    await adapter.write("backups/lighting-audits-2026-03-01.json", "{}");
    await adapter.write("backups/readme.txt", "x");
    await adapter.write("backups/lighting-audits-2026-1-2.json", "x");
    expect(await store.listBackups()).toEqual(["lighting-audits-2026-03-01.json", "lighting-audits-2026-01-02.json"]);
  });
  it("backs up the previous contents, not the new ones", async () => {
    const { adapter, store } = await open();
    const before = await adapter.readText(DATA_FILE);
    await store.save(addSite(store.data, "A").data);
    expect(await adapter.readText(backupOf("2026-12-14"))).toBe(before);
  });
  it("retries a busy backup write, and still saves", async () => {
    const { adapter, store } = await open();
    adapter.failNextWrites = 1; // the backup write is first
    await store.save(addSite(store.data, "A").data);
    expect(await adapter.list("backups")).toHaveLength(1);
    expect(JSON.parse((await adapter.readText(DATA_FILE))!).sites).toHaveLength(1);
  });
});

describe("changed elsewhere", () => {
  it("doesn't change the data file or the in-memory data when blocked", async () => {
    const { adapter, store } = await open();
    const theirs = serializeAuditData(addSite(emptyData(), "Theirs").data);
    adapter.touchExternally(DATA_FILE, theirs);
    const writes = adapter.writeCount;
    await expect(store.save(addSite(store.data, "Mine").data)).rejects.toBeInstanceOf(ChangedElsewhereError);
    expect(adapter.writeCount).toBe(writes);
    expect(store.data.sites).toEqual([]);
    expect(await adapter.list("backups")).toEqual([]); // nothing backed up for a refused save
  });
  it("keeps refusing until the person picks reload or overwrite", async () => {
    const { adapter, store } = await open();
    adapter.touchExternally(DATA_FILE, serializeAuditData(addSite(emptyData(), "Theirs").data));
    const mine = addSite(store.data, "Mine").data;
    await expect(store.save(mine)).rejects.toBeInstanceOf(ChangedElsewhereError);
    await expect(store.save(mine)).rejects.toBeInstanceOf(ChangedElsewhereError);
  });
  it("overwrite writes my version and later saves work normally", async () => {
    const { adapter, store } = await open();
    adapter.touchExternally(DATA_FILE, serializeAuditData(addSite(emptyData(), "Theirs").data));
    await store.save(addSite(store.data, "Mine").data, { overwrite: true });
    expect(JSON.parse((await adapter.readText(DATA_FILE))!).sites[0].name).toBe("Mine");
    await store.save(addSite(store.data, "More").data);
    expect(store.data.sites).toHaveLength(2);
  });
  it("detects a change made when the file was deleted", async () => {
    const { adapter, store } = await open();
    await adapter.remove(DATA_FILE);
    await expect(store.save(addSite(store.data, "Mine").data)).rejects.toBeInstanceOf(ChangedElsewhereError);
  });
  it("a failed save in a queue doesn't stop the next one", async () => {
    const { adapter, store } = await open();
    adapter.touchExternally(DATA_FILE, serializeAuditData(addSite(emptyData(), "Theirs").data));
    const a = store.save(addSite(store.data, "A").data);
    const b = store.save(addSite(store.data, "B").data, { overwrite: true });
    await expect(a).rejects.toBeInstanceOf(ChangedElsewhereError);
    await expect(b).resolves.toBeUndefined();
    expect(store.data.sites[0].name).toBe("B");
  });
  it("reload throws NoDataFileError if the file is gone", async () => {
    const { adapter, store } = await open();
    await adapter.remove(DATA_FILE);
    await expect(store.reload()).rejects.toBeInstanceOf(NoDataFileError);
  });
  it("reload rejects a damaged replacement and keeps the current data", async () => {
    const { adapter, store } = await open();
    await store.save(addSite(store.data, "A").data);
    adapter.touchExternally(DATA_FILE, "garbage");
    await expect(store.reload()).rejects.toThrow(/damaged/);
    expect(store.data.sites).toHaveLength(1);
  });
});

describe("write retries", () => {
  it("waits the configured delays between busy retries, in order", async () => {
    const waits: number[] = [];
    const { adapter, store } = await open(new MemoryAdapter(), () => "2026-12-14", {
      retryDelays: [250, 500, 1000, 2000],
      sleep: async (ms: number) => void waits.push(ms),
    });
    await store.save(addSite(store.data, "A").data); // today's backup exists now
    waits.length = 0;
    adapter.failNextWrites = 3;
    await store.save(addSite(store.data, "B").data);
    expect(waits).toEqual([250, 500, 1000]);
  });
  it("works on the 4th retry but gives up on the 5th failure", async () => {
    const { adapter, store } = await open();
    await store.save(addSite(store.data, "A").data);
    adapter.failNextWrites = 4;
    await expect(store.save(addSite(store.data, "B").data)).resolves.toBeUndefined();
    adapter.failNextWrites = 5;
    const before = adapter.writeCount;
    await expect(store.save(addSite(store.data, "C").data)).rejects.toMatchObject({ name: "NoModificationAllowedError" });
    expect(adapter.writeCount - before).toBe(5); // first try + 4 retries
  });
  it("retries on InvalidStateError too", async () => {
    const { adapter, store } = await open();
    adapter.failWith = "InvalidStateError";
    adapter.failNextWrites = 1;
    await expect(store.save(addSite(store.data, "A").data)).resolves.toBeUndefined();
  });
  it("retries a busy photo write, and fails cleanly when it never works", async () => {
    const { adapter, store } = await open();
    adapter.failNextWrites = 2;
    const path = await store.savePhoto(new Blob(["x"]), "e1");
    expect(await adapter.stat(path)).not.toBeNull();
    adapter.failNextWrites = 99;
    await expect(store.savePhoto(new Blob(["y"]), "e1")).rejects.toMatchObject({ name: "NoModificationAllowedError" });
    expect(await adapter.list(PHOTOS_DIR)).toHaveLength(1);
  });
  it("after a failed save, the file on disk is unchanged and a re-save isn't flagged as changed elsewhere", async () => {
    const { adapter, store } = await open();
    await store.save(addSite(store.data, "A").data);
    const disk = await adapter.readText(DATA_FILE);
    adapter.failNextWrites = 99;
    await expect(store.save(addSite(store.data, "B").data)).rejects.toBeDefined();
    expect(await adapter.readText(DATA_FILE)).toBe(disk);
    adapter.failNextWrites = 0;
    await expect(store.save(addSite(store.data, "B").data)).resolves.toBeUndefined();
  });
});

describe("photos", () => {
  it("gives each photo a unique name, even for the same entry", async () => {
    const { store } = await open();
    const a = await store.savePhoto(new Blob(["1"]), "e1");
    const b = await store.savePhoto(new Blob(["2"]), "e1");
    expect(a).not.toBe(b);
    expect(a.startsWith("photos/e1-")).toBe(true);
  });
  it("reads back null for a missing photo", async () => {
    const { store } = await open();
    expect(await store.readPhoto("photos/nope.jpg")).toBeNull();
  });
  it("deleting removes only the named photos, and missing names are fine", async () => {
    const { store } = await open();
    const a = await store.savePhoto(new Blob(["1"]), "e1");
    const b = await store.savePhoto(new Blob(["2"]), "e2");
    await store.deletePhotos([a, "photos/never-existed.jpg"]);
    expect(await store.readPhoto(a)).toBeNull();
    expect(await (await store.readPhoto(b))!.text()).toBe("2");
    await expect(store.deletePhotos([])).resolves.toBeUndefined();
  });
  it("keeps the photo bytes exactly", async () => {
    const { store } = await open();
    const bytes = new Uint8Array([0xff, 0xd8, 0, 1, 2, 255]);
    const p = await store.savePhoto(new Blob([bytes], { type: "image/jpeg" }), "e1");
    expect([...new Uint8Array(await (await store.readPhoto(p))!.arrayBuffer())]).toEqual([...bytes]);
  });
});

describe("moving data", () => {
  it("throws NoDataFileError when the source has no data", async () => {
    await expect(moveData(new MemoryAdapter("A"), new MemoryAdapter("B"), fast)).rejects.toBeInstanceOf(NoDataFileError);
  });
  it("leaves a target that already has data completely untouched when refused", async () => {
    const { store: s1 } = await open(new MemoryAdapter("A"));
    await s1.save(addSite(s1.data, "Source").data);
    const { adapter: to, store: s2 } = await open(new MemoryAdapter("B"));
    await s2.save(addSite(s2.data, "Target").data);
    const before = await to.readText(DATA_FILE);
    const files = [...to.files.keys()].sort();
    await expect(moveData(s1.adapter, to, fast)).rejects.toThrow(/already has a Lumos data file/);
    expect(await to.readText(DATA_FILE)).toBe(before);
    expect([...to.files.keys()].sort()).toEqual(files);
  });
  it("with overwrite, replaces the target's data file with the source's", async () => {
    const { store: s1 } = await open(new MemoryAdapter("A"));
    await s1.save(addSite(s1.data, "Source").data);
    const { adapter: to, store: s2 } = await open(new MemoryAdapter("B"));
    await s2.save(addSite(s2.data, "Target").data);
    const moved = await moveData(s1.adapter, to, { ...fast, overwrite: true });
    expect(moved.data.sites.map((s) => s.name)).toEqual(["Source"]);
  });
  it("copies photo bytes exactly and the moved store can save and back up on its own", async () => {
    const { adapter: from, store } = await open(new MemoryAdapter("A"));
    await store.save(addSite(store.data, "Plant").data);
    const p = await store.savePhoto(new Blob([new Uint8Array([1, 2, 3])]), "e1");
    const to = new MemoryAdapter("B");
    const moved = await moveData(from, to, { ...fast, today: () => "2026-12-20" });
    expect([...new Uint8Array(await (await moved.readPhoto(p))!.arrayBuffer())]).toEqual([1, 2, 3]);
    await moved.save(addSite(moved.data, "New").data);
    expect(await moved.listBackups()).toContain("lighting-audits-2026-12-20.json");
    expect(JSON.parse((await from.readText(DATA_FILE))!).sites).toHaveLength(1); // source unchanged
  });
  it("works for a brand-new data file with no photos or backups", async () => {
    const { adapter: from } = await open(new MemoryAdapter("A"));
    const moved = await moveData(from, new MemoryAdapter("B"), fast);
    expect(moved.data.sites).toEqual([]);
  });
});
