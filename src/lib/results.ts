// Keeps the Phase 0 test results on this device so they survive closing and reopening the app.
import { useCallback, useEffect, useState } from "react";

export type Status = "untested" | "pass" | "warn" | "fail";
export interface Result {
  status: Status;
  detail: string;
  at: string;
}

export const TESTS = [
  { id: "install", label: "Installed as an app" },
  { id: "folderFeature", label: "Folder feature available" },
  { id: "localSave", label: "Save to a folder on the Surface" },
  { id: "onedriveSave", label: "Save to a OneDrive folder" },
  { id: "permission", label: "Folder still allowed after reopening" },
  { id: "camera", label: "Built-in camera screen" },
  { id: "photoSave", label: "Photo saved to the data folder" },
  { id: "oldCamera", label: "Old-style photo button (for comparison)" },
  { id: "location", label: "Get location" },
  { id: "offline", label: "Opens with Wi-Fi off" },
] as const;

export type TestId = (typeof TESTS)[number]["id"];
type Results = Partial<Record<TestId, Result>>;

const KEY = "lumos-phase0-results";

function load(): Results {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "{}") as Results;
  } catch {
    return {};
  }
}

export function useResults() {
  const [results, setResults] = useState<Results>(load);

  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify(results));
  }, [results]);

  const record = useCallback((id: TestId, status: Status, detail: string) => {
    setResults((r) => ({ ...r, [id]: { status, detail, at: new Date().toLocaleString() } }));
  }, []);

  const reset = useCallback(() => setResults({}), []);

  return { results, record, reset };
}
