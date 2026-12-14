/* eslint-disable react-refresh/only-export-components */
// Connects the screens to the data folder: opening it, saving every change, and handling problems.
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { emptyData, type AuditData } from "@/domain/model";
import { FsAccessAdapter } from "@/storage/fsAccessAdapter";
import { ChangedElsewhereError, DataStore, moveData, NoDataFileError, TargetHasDataError } from "@/storage/dataStore";
import {
  folderFeatureAvailable,
  getCurrentFolder,
  getRecentFolders,
  hasPermission,
  pickFolder,
  setCurrentFolder,
} from "@/storage/folders";

export type FolderStatus = "loading" | "unsupported" | "setup" | "reconnect" | "ready";

interface DataContextValue {
  status: FolderStatus;
  data: AuditData;
  store?: DataStore;
  folderName: string;
  recentFolders: FileSystemDirectoryHandle[];
  /** A problem to show the person (plain language). */
  problem: string;
  clearProblem: () => void;
  setProblem: (message: string) => void;
  /** True while a "changed elsewhere" choice is waiting. */
  conflict: boolean;
  resolveConflict: (choice: "reload" | "overwrite") => Promise<void>;
  /** Applies a change and saves it. Resolves to true once saved. */
  update: (change: (data: AuditData) => AuditData) => Promise<boolean>;
  createFolder: () => Promise<void>;
  openFolder: () => Promise<void>;
  switchToFolder: (handle: FileSystemDirectoryHandle) => Promise<void>;
  reconnect: () => Promise<void>;
  moveToFolder: () => Promise<boolean>;
}

const DataContext = createContext<DataContextValue | undefined>(undefined);

const isAbort = (e: unknown) => (e as { name?: string })?.name === "AbortError";

function describe(e: unknown): string {
  const err = e as { name?: string; message?: string };
  switch (err?.name) {
    case "NoModificationAllowedError":
    case "InvalidStateError":
      return "The data file is busy (OneDrive may be syncing it). Wait a moment and try again.";
    case "NotAllowedError":
    case "SecurityError":
      return "Lumos isn't allowed to use that folder. Open the folder again and choose Allow.";
    case "NotFoundError":
      return "The data folder can't be found. It may have been moved, renamed, or set to online-only in OneDrive.";
    case "QuotaExceededError":
      return "The disk is full, so the change couldn't be saved.";
    default:
      return err?.message || "Something went wrong while saving.";
  }
}

export function DataProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<FolderStatus>("loading");
  const [store, setStore] = useState<DataStore>();
  const [data, setData] = useState<AuditData>(emptyData);
  const [folderName, setFolderName] = useState("");
  const [recentFolders, setRecentFolders] = useState<FileSystemDirectoryHandle[]>([]);
  const [problem, setProblem] = useState("");
  const [conflict, setConflict] = useState(false);
  const pending = useRef<{ next: AuditData; resolve: (ok: boolean) => void } | null>(null);
  const chain = useRef<Promise<unknown>>(Promise.resolve());

  const refreshRecent = useCallback(async () => setRecentFolders(await getRecentFolders()), []);

  /** Opens a folder handle. create: make a data file if there isn't one. */
  const openHandle = useCallback(
    async (handle: FileSystemDirectoryHandle, create: boolean) => {
      const { store: s } = await DataStore.open(new FsAccessAdapter(handle), { create });
      await setCurrentFolder(handle);
      setStore(s);
      setData(s.data);
      setFolderName(handle.name);
      setStatus("ready");
      setProblem("");
      await refreshRecent();
    },
    [refreshRecent],
  );

  // On launch: reopen the last folder if Edge still allows it.
  useEffect(() => {
    (async () => {
      if (!folderFeatureAvailable()) return setStatus("unsupported");
      await refreshRecent();
      const handle = await getCurrentFolder();
      if (!handle) return setStatus("setup");
      setFolderName(handle.name);
      try {
        if (await hasPermission(handle)) await openHandle(handle, false);
        else setStatus("reconnect");
      } catch (e) {
        setProblem(e instanceof NoDataFileError ? `${e.message} Choose your data folder again.` : describe(e));
        setStatus("setup");
      }
    })();
  }, [openHandle, refreshRecent]);

  const update = useCallback(
    (change: (d: AuditData) => AuditData) => {
      const run = chain.current.then(async () => {
        if (!store) return false;
        const next = change(store.data);
        try {
          await store.save(next);
          setData(store.data);
          return true;
        } catch (e) {
          if (e instanceof ChangedElsewhereError) {
            setConflict(true);
            return new Promise<boolean>((resolve) => (pending.current = { next, resolve }));
          }
          setProblem(describe(e));
          return false;
        }
      });
      chain.current = run.catch(() => {});
      return run;
    },
    [store],
  );

  const resolveConflict = useCallback(
    async (choice: "reload" | "overwrite") => {
      const p = pending.current;
      pending.current = null;
      setConflict(false);
      if (!store) return p?.resolve(false);
      try {
        if (choice === "overwrite" && p) {
          await store.save(p.next, { overwrite: true });
          setData(store.data);
          p.resolve(true);
        } else {
          setData(await store.reload());
          p?.resolve(false);
        }
      } catch (e) {
        setProblem(describe(e));
        p?.resolve(false);
      }
    },
    [store],
  );

  const createFolder = useCallback(async () => {
    try {
      await openHandle(await pickFolder(), true);
    } catch (e) {
      if (!isAbort(e)) setProblem(describe(e));
    }
  }, [openHandle]);

  const openFolder = useCallback(async () => {
    try {
      await openHandle(await pickFolder(), false);
    } catch (e) {
      if (isAbort(e)) return;
      setProblem(
        e instanceof NoDataFileError
          ? `${e.message} Pick the folder that holds lighting-audits.json, or use "Create a new data folder".`
          : describe(e),
      );
    }
  }, [openHandle]);

  const switchToFolder = useCallback(
    async (handle: FileSystemDirectoryHandle) => {
      try {
        if (!(await hasPermission(handle, true))) return setProblem(`Lumos wasn't allowed to use "${handle.name}".`);
        await openHandle(handle, false);
      } catch (e) {
        setProblem(describe(e));
      }
    },
    [openHandle],
  );

  const reconnect = useCallback(async () => {
    const handle = await getCurrentFolder();
    if (!handle) return setStatus("setup");
    await switchToFolder(handle);
  }, [switchToFolder]);

  const moveToFolder = useCallback(async () => {
    if (!store) return false;
    try {
      const target = await pickFolder();
      if (await target.isSameEntry((store.adapter as FsAccessAdapter).handle)) {
        setProblem("That's the folder Lumos is already using. Pick a different one.");
        return false;
      }
      await chain.current; // let any save in progress finish first
      const moved = await moveData(store.adapter, new FsAccessAdapter(target));
      await setCurrentFolder(target);
      setStore(moved);
      setData(moved.data);
      setFolderName(target.name);
      await refreshRecent();
      return true;
    } catch (e) {
      if (isAbort(e)) return false;
      setProblem(
        e instanceof TargetHasDataError
          ? `${e.message} To use that data instead, choose "Open a different folder".`
          : describe(e),
      );
      return false;
    }
  }, [store, refreshRecent]);

  return (
    <DataContext.Provider
      value={{
        status,
        data,
        store,
        folderName,
        recentFolders,
        problem,
        clearProblem: () => setProblem(""),
        setProblem,
        conflict,
        resolveConflict,
        update,
        createFolder,
        openFolder,
        switchToFolder,
        reconnect,
        moveToFolder,
      }}
    >
      {children}
    </DataContext.Provider>
  );
}

export function useData() {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error("useData must be used inside DataProvider");
  return ctx;
}
