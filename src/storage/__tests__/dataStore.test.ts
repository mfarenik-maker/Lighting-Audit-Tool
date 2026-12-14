import { describe, expect, it } from "vitest";
import { DATA_FILE, emptyData, serializeAuditData } from "@/domain/model";
import { addSite } from "@/domain/ops";
import { MemoryAdapter } from "../memoryAdapter";
import { ChangedElsewhereError, DataStore, moveData, NoDataFileError, TargetHasDataError } from "../dataStore";

const fast = { sleep: async () => {}, retryDelays: [1, 1, 1, 1] };

async function newStore(adapter = new MemoryAdapter(), today = "2026-12-14") {
  const { store, created } = await DataStore.open(adapter, { ...fast, create: true, today: () => today });
  return { adapter, store, created };
}

describe("opening a folder", () => {
  it("creates a data file in an empty folder", async () => {
    const { adapter, store, created } = await newStore();
    expect(created).toBe(true);
    expect(store.data.sites).toEqual([]);
    expect(await adapter.readText(DATA_FILE)).toContain('"app": "Lumos"');
  });

  it("refuses an empty folder when asked to open existing data", async () => {
    await expect(DataStore.open(new MemoryAdapter("Empty"), fast)).rejects.toBeInstanceOf(NoDataFileError);
  });

  it("loads what was saved", async () => {
    const { adapter, store } = await newStore();
    await store.save(addSite(store.data, "Plant").data);
    const { store: again, created } = await DataStore.open(adapter, fast);
    expect(created).toBe(false);
    expect(again.data.sites.map((s) => s.name)).toEqual(["Plant"]);
  });
});

describe("saving", () => {
  it("saves in order even when saves overlap", async () => {
    const { adapter, store } = await newStore();
    const a = addSite(store.data, "A").data;
    const b = addSite(a, "B").data;
    await Promise.all([store.save(a), store.save(b)]);
    const disk = JSON.parse((await adapter.readText(DATA_FILE))!);
    expect(disk.sites.map((s: { name: string }) => s.name)).toEqual(["A", "B"]);
  });

  it("retries when the file is busy (e.g. OneDrive uploading)", async () => {
    const { adapter, store } = await newStore();
    adapter.failNextWrites = 2;
    await store.save(addSite(store.data, "A").data);
    expect(store.data.sites).toHaveLength(1);
  });

  it("gives up after a few busy retries and keeps the old data", async () => {
    const { adapter, store } = await newStore();
    await store.save(addSite(store.data, "A").data); // makes today's backup, so only data-file writes remain
    adapter.failNextWrites = 99;
    await expect(store.save(addSite(store.data, "B").data)).rejects.toMatchObject({ name: "NoModificationAllowedError" });
    expect(store.data.sites.map((s) => s.name)).toEqual(["A"]);
    adapter.failNextWrites = 0;
    await store.save(addSite(store.data, "C").data); // the store still works afterward
    expect(store.data.sites.map((s) => s.name)).toEqual(["A", "C"]);
  });

  it("doesn't retry on other errors", async () => {
    const { adapter, store } = await newStore();
    await store.save(addSite(store.data, "A").data);
    adapter.failNextWrites = 1;
    adapter.failWith = "NotAllowedError";
    const before = adapter.writeCount;
    await expect(store.save(addSite(store.data, "B").data)).rejects.toMatchObject({ name: "NotAllowedError" });
    expect(adapter.writeCount - before).toBe(1);
  });
});

describe('"changed elsewhere" check', () => {
  it("stops instead of overwriting a file changed outside Lumos", async () => {
    const { adapter, store } = await newStore();
    const theirs = serializeAuditData(addSite(emptyData(), "From the other computer").data);
    adapter.touchExternally(DATA_FILE, theirs);
    await expect(store.save(addSite(store.data, "Mine").data)).rejects.toBeInstanceOf(ChangedElsewhereError);
    expect(await adapter.readText(DATA_FILE)).toBe(theirs);
  });

  it("can load the other version instead", async () => {
    const { adapter, store } = await newStore();
    adapter.touchExternally(DATA_FILE, serializeAuditData(addSite(emptyData(), "Theirs").data));
    const data = await store.reload();
    expect(data.sites[0].name).toBe("Theirs");
    await store.save(addSite(data, "Mine").data); // and save normally afterward
    expect(store.data.sites).toHaveLength(2);
  });

  it("can overwrite on purpose, keeping the other version in a backup", async () => {
    const { adapter, store } = await newStore();
    await store.save(addSite(store.data, "A").data);
    const theirs = serializeAuditData(addSite(emptyData(), "Theirs").data);
    adapter.touchExternally(DATA_FILE, theirs);
    await adapter.remove("backups/lighting-audits-2026-12-14.json");
    await store.save(addSite(store.data, "Mine").data, { overwrite: true });
    expect(await adapter.readText("backups/lighting-audits-2026-12-14.json")).toBe(theirs);
  });

  it("ignores a touch that didn't change the contents", async () => {
    const { adapter, store } = await newStore();
    adapter.touchExternally(DATA_FILE, (await adapter.readText(DATA_FILE))!);
    await expect(store.save(addSite(store.data, "A").data)).resolves.toBeUndefined();
  });
});

describe("backups", () => {
  it("keeps one copy per day, from before that day's first change", async () => {
    const adapter = new MemoryAdapter();
    let day = "2026-12-14";
    const { store } = await DataStore.open(adapter, { ...fast, create: true, today: () => day });
    await store.save(addSite(store.data, "A").data);
    await store.save(addSite(store.data, "B").data);
    expect(await store.listBackups()).toEqual(["lighting-audits-2026-12-14.json"]);
    expect(JSON.parse((await adapter.readText("backups/lighting-audits-2026-12-14.json"))!).sites).toHaveLength(0);
    day = "2026-12-15";
    await store.save(addSite(store.data, "C").data);
    const backups = await store.listBackups();
    expect(backups[0]).toBe("lighting-audits-2026-12-15.json");
    expect(JSON.parse((await adapter.readText(`backups/${backups[0]}`))!).sites).toHaveLength(2);
  });

  it("keeps only the newest 30", async () => {
    const adapter = new MemoryAdapter();
    for (let i = 1; i <= 31; i++) await adapter.write(`backups/lighting-audits-2026-01-${String(i).padStart(2, "0")}.json`, "{}");
    await adapter.write("backups/notes.txt", "keep me");
    const { store } = await DataStore.open(adapter, { ...fast, create: true, today: () => "2026-02-01" });
    await store.save(addSite(store.data, "A").data);
    const list = await store.listBackups();
    expect(list).toHaveLength(30);
    expect(list[0]).toBe("lighting-audits-2026-02-01.json");
    expect(list).not.toContain("lighting-audits-2026-01-01.json");
    expect(list).not.toContain("lighting-audits-2026-01-02.json");
    expect(await adapter.readText("backups/notes.txt")).toBe("keep me"); // other files left alone
  });
});

describe("photos", () => {
  it("saves, reads and deletes photo files", async () => {
    const { store } = await newStore();
    const path = await store.savePhoto(new Blob(["jpegbytes"], { type: "image/jpeg" }), "entry1");
    expect(path).toMatch(/^photos\/entry1-[0-9a-f]{8}\.jpg$/);
    expect(await (await store.readPhoto(path))!.text()).toBe("jpegbytes");
    await store.deletePhotos([path]);
    expect(await store.readPhoto(path)).toBeNull();
  });
});

describe("moving data to another folder", () => {
  it("copies the data file, photos and backups, and opens the new folder", async () => {
    const { adapter: from, store } = await newStore(new MemoryAdapter("Local"));
    await store.save(addSite(store.data, "Plant").data);
    await store.savePhoto(new Blob(["p"]), "e1");
    const to = new MemoryAdapter("OneDrive");
    const moved = await moveData(from, to, fast);
    expect(moved.adapter.name).toBe("OneDrive");
    expect(moved.data.sites[0].name).toBe("Plant");
    expect(await to.list("photos")).toHaveLength(1);
    expect(await to.list("backups")).toHaveLength(1);
    expect(await from.readText(DATA_FILE)).not.toBeNull(); // original left in place
  });

  it("won't overwrite a folder that already has data unless told to", async () => {
    const { adapter: from } = await newStore(new MemoryAdapter("A"));
    const { adapter: to } = await newStore(new MemoryAdapter("B"));
    await expect(moveData(from, to, fast)).rejects.toBeInstanceOf(TargetHasDataError);
    await expect(moveData(from, to, { ...fast, overwrite: true })).resolves.toBeDefined();
  });

  it("won't copy a damaged data file", async () => {
    const from = new MemoryAdapter("A");
    await from.write(DATA_FILE, "{broken");
    const to = new MemoryAdapter("B");
    await expect(moveData(from, to, fast)).rejects.toThrow(/damaged/);
    expect(await to.readText(DATA_FILE)).toBeNull();
  });
});
