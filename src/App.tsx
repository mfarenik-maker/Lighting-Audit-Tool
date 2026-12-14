import { useEffect, useRef, useState } from "react";
import { Lightbulb, Wifi, WifiOff, Camera, MapPin, FolderOpen, Download, Copy, RotateCcw } from "lucide-react";
import { useRegisterSW } from "virtual:pwa-register/react";
import { Button, Card, Detail } from "@/components/ui";
import { TESTS, useResults, type Status, type TestId } from "@/lib/results";
import {
  askPermission,
  folderFeatureAvailable,
  forgetFolder,
  loadSavedFolder,
  permissionState,
  pickFolder,
  readTestRecord,
  savePhoto,
  saveTestRecord,
  type FolderKind,
  type SavedFolder,
  type TestRecord,
} from "@/lib/folder";

const VERSION = "0.0.1 (Phase 0 Surface test)";

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const isInstalled = () => window.matchMedia("(display-mode: standalone)").matches;

export default function App() {
  const { results, record, reset } = useResults();
  const r = (id: TestId) => results[id];

  // ---------- Offline / install ----------
  const [online, setOnline] = useState(navigator.onLine);
  const { offlineReady: [offlineReady] } = useRegisterSW();
  const [swActive, setSwActive] = useState(false);
  const [installEvent, setInstallEvent] = useState<InstallPromptEvent | null>(null);
  const installed = isInstalled();

  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setInstallEvent(e as InstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    navigator.serviceWorker?.ready.then(() => setSwActive(true));
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
      window.removeEventListener("beforeinstallprompt", onPrompt);
    };
  }, []);

  // Checks that run once each time the app opens.
  useEffect(() => {
    if (isInstalled()) record("install", "pass", "Lumos is running in its own app window.");
    record(
      "folderFeature",
      folderFeatureAvailable() ? "pass" : "fail",
      folderFeatureAvailable()
        ? "This browser supports picking a data folder."
        : "This browser can't pick a data folder. Open the link in Microsoft Edge.",
    );
    if (!navigator.onLine) record("offline", "pass", "Lumos opened with no internet connection.");
  }, [record]);

  const ready = offlineReady || swActive;

  // ---------- Data folder ----------
  const [folder, setFolder] = useState<SavedFolder>();
  const [perm, setPerm] = useState<PermissionState>();
  const [saved, setSaved] = useState<TestRecord | null>(null);
  const [folderError, setFolderError] = useState("");

  useEffect(() => {
    (async () => {
      const f = await loadSavedFolder();
      if (!f) return;
      setFolder(f);
      const p = await permissionState(f.handle);
      setPerm(p);
      if (p === "granted") {
        record("permission", "pass", `Reopened and "${f.handle.name}" was still allowed. No prompt needed.`);
        setSaved(await readTestRecord(f.handle).catch(() => null));
      } else {
        record("permission", "warn", `Reopened and "${f.handle.name}" needed one tap to allow again.`);
      }
    })();
  }, [record]);

  const saveId = (kind: FolderKind): TestId => (kind === "local" ? "localSave" : "onedriveSave");

  async function choose(kind: FolderKind) {
    setFolderError("");
    try {
      const f = await pickFolder(kind);
      setFolder(f);
      setPerm(await permissionState(f.handle));
      await doSave(f);
    } catch (e) {
      const err = e as DOMException;
      if (err.name === "AbortError") return; // user closed the picker
      setFolderError(err.message);
      record(saveId(kind), "fail", `Couldn't use the folder: ${err.name}: ${err.message}`);
    }
  }

  async function doSave(f = folder) {
    if (!f) return;
    setFolderError("");
    try {
      const rec = await saveTestRecord(f.handle);
      setSaved(rec);
      record(
        saveId(f.kind),
        "pass",
        `Saved to "${f.handle.name}" and read it back. Save number ${rec.saveCount}.`,
      );
    } catch (e) {
      const err = e as DOMException;
      setFolderError(`${err.name}: ${err.message}`);
      record(saveId(f.kind), "fail", `Save failed: ${err.name}: ${err.message}`);
    }
  }

  async function reconnect() {
    if (!folder) return;
    const p = await askPermission(folder.handle);
    setPerm(p);
    if (p === "granted") setSaved(await readTestRecord(folder.handle).catch(() => null));
  }

  // ---------- Camera ----------
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraOn, setCameraOn] = useState(false);
  const [photoUrl, setPhotoUrl] = useState("");
  const [cameraMsg, setCameraMsg] = useState("");

  async function startCamera() {
    setCameraMsg("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOn(true);
      requestAnimationFrame(() => {
        if (videoRef.current) videoRef.current.srcObject = stream;
      });
    } catch (e) {
      const err = e as DOMException;
      const msg =
        err.name === "NotAllowedError"
          ? "Camera permission was blocked. Check Windows Settings > Privacy & security > Camera."
          : err.name === "NotFoundError"
            ? "No camera was found."
            : `${err.name}: ${err.message}`;
      setCameraMsg(msg);
      record("camera", "fail", msg);
    }
  }

  function stopCamera() {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCameraOn(false);
  }

  useEffect(() => stopCamera, []);

  async function capture() {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const scale = Math.min(1, 2000 / Math.max(video.videoWidth, video.videoHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    canvas.getContext("2d")!.drawImage(video, 0, 0, canvas.width, canvas.height);
    const cam = streamRef.current?.getVideoTracks()[0]?.label ?? "";
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/jpeg", 0.85));
    stopCamera();
    if (!blob) return;
    setPhotoUrl(URL.createObjectURL(blob));
    record("camera", "pass", `Took a ${canvas.width}×${canvas.height} photo (${Math.round(blob.size / 1024)} KB).${cam ? ` Camera: ${cam}.` : ""}`.trim());
    if (folder && perm === "granted") {
      try {
        const path = await savePhoto(folder.handle, blob);
        record("photoSave", "pass", `Saved as ${path} in "${folder.handle.name}".`);
      } catch (e) {
        record("photoSave", "fail", `Photo save failed: ${(e as Error).message}`);
      }
    } else {
      record("photoSave", "warn", "Photo taken, but no data folder is connected, so it wasn't saved. Do step 2 first.");
    }
  }

  // ---------- Old-style photo input ----------
  const [oldTried, setOldTried] = useState(false);
  const oldReport = (status: Status, what: string) => record("oldCamera", status, what);

  // ---------- Location ----------
  const [locating, setLocating] = useState(false);
  const [coords, setCoords] = useState<{ lat: number; lng: number; acc: number } | null>(null);
  const [locMsg, setLocMsg] = useState("");

  function locate() {
    if (!("geolocation" in navigator)) {
      record("location", "fail", "This browser has no location feature.");
      return;
    }
    setLocating(true);
    setLocMsg("");
    const started = performance.now();
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const c = { lat: pos.coords.latitude, lng: pos.coords.longitude, acc: Math.round(pos.coords.accuracy) };
        setCoords(c);
        const secs = ((performance.now() - started) / 1000).toFixed(1);
        record("location", c.acc <= 100 ? "pass" : "warn", `Got a location, accurate to about ±${c.acc} m, in ${secs} s.`);
      },
      (err) => {
        setLocating(false);
        const msg =
          err.code === err.PERMISSION_DENIED
            ? "Location permission is off. Check Windows Settings > Privacy & security > Location, and let apps use your location."
            : err.code === err.POSITION_UNAVAILABLE
              ? "Couldn't work out a location. Make sure Wi-Fi is on: this Surface estimates location from nearby Wi-Fi networks."
              : "Finding the location took too long (over 20 seconds). Try again.";
        setLocMsg(msg);
        record("location", "fail", msg);
      },
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 },
    );
  }

  // ---------- Results ----------
  const [copied, setCopied] = useState("");
  function resultsText() {
    const lines = [`Lumos Phase 0 test results (version ${VERSION})`, `Date: ${new Date().toLocaleString()}`, ""];
    for (const t of TESTS) {
      const res = results[t.id];
      const word = { untested: "NOT TESTED", pass: "WORKED", warn: "PARTLY", fail: "FAILED" }[res?.status ?? "untested"];
      lines.push(`${word}: ${t.label}${res ? ` - ${res.detail}` : ""}`);
    }
    lines.push("", `Browser: ${navigator.userAgent}`, `Screen: ${screen.width}×${screen.height}`);
    return lines.join("\n");
  }
  async function copyResults() {
    try {
      await navigator.clipboard.writeText(resultsText());
      setCopied("Copied. Paste it into your message to Claude.");
    } catch {
      setCopied("Couldn't copy automatically. Select the text in the box below and copy it.");
    }
  }

  return (
    <div className="min-h-svh">
      <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-3xl items-center gap-3 px-4">
          <div className="rounded-lg bg-primary p-1.5">
            <Lightbulb className="h-5 w-5 text-primary-foreground" />
          </div>
          <span className="font-semibold">Lumos</span>
          <span className="rounded-full bg-secondary px-2.5 py-0.5 text-xs text-muted-foreground">Surface test</span>
          <span className="ml-auto inline-flex items-center gap-1.5 text-sm text-muted-foreground">
            {online ? <Wifi className="h-4 w-4" /> : <WifiOff className="h-4 w-4" />}
            {online ? "Online" : "Offline"}
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-3xl space-y-4 px-4 py-6">
        <div>
          <h1 className="text-2xl font-bold">Will Lumos work on this Surface?</h1>
          <p className="mt-1 text-muted-foreground">
            Go through the steps in order. Each one shows whether it worked. At the end, copy the results and send them
            back. Nothing here is a real audit, and the test files are safe to delete afterward.
          </p>
        </div>

        <Card step={1} title="Install Lumos" result={r("install")}>
          {installed ? (
            <p>Lumos is open as an installed app. 👍</p>
          ) : (
            <>
              <p>
                Install Lumos so it gets its own icon and window. In Edge, use the button below, or the{" "}
                <b>App available / Install</b> icon at the right end of the address bar, or the <b>…</b> menu &gt;{" "}
                <b>Apps</b> &gt; <b>Install Lumos</b>.
              </p>
              <p>After installing, keep going in the new Lumos window, not in Edge.</p>
              <Button
                disabled={!installEvent}
                onClick={async () => {
                  if (!installEvent) return;
                  await installEvent.prompt();
                  const choice = await installEvent.userChoice;
                  if (choice.outcome === "dismissed") record("install", "warn", "The install prompt was closed without installing.");
                  setInstallEvent(null);
                }}
              >
                <Download className="h-4 w-4" /> Install Lumos
              </Button>
              {!installEvent && (
                <p className="text-muted-foreground">
                  If this button stays gray, use Edge's own menu instead. If Edge offers no way to install, your
                  device settings may block it: note that in your reply.
                </p>
              )}
            </>
          )}
        </Card>

        <Card step={2} title="Pick a data folder and save" result={r("localSave") ?? r("folderFeature")}>
          <p>
            First, a folder on the Surface. In the window that opens, go to <b>Documents</b>, make a new folder called{" "}
            <b>Lumos Test</b>, open it, and click <b>Select folder</b>. Edge will ask to let Lumos edit files there:
            choose <b>Edit files</b> (or <b>Allow</b>).
          </p>
          <Button disabled={!folderFeatureAvailable()} onClick={() => choose("local")}>
            <FolderOpen className="h-4 w-4" /> Pick a folder on this Surface
          </Button>
          <Detail result={r("localSave")} />
          {!folderFeatureAvailable() && <Detail result={r("folderFeature")} />}
        </Card>

        <Card step={3} title="Try a OneDrive folder" result={r("onedriveSave")}>
          <p>
            Same thing, but inside your <b>OneDrive</b> folder (it's in the left side of the picker). Make a folder called{" "}
            <b>Lumos Test</b> there and select it.
          </p>
          <Button disabled={!folderFeatureAvailable()} onClick={() => choose("onedrive")}>
            <FolderOpen className="h-4 w-4" /> Pick a folder in OneDrive
          </Button>
          <Detail result={r("onedriveSave")} />
        </Card>

        {folder && (
          <section className="rounded-lg border border-primary/40 bg-card p-5 text-sm">
            <p>
              Folder in use: <b>{folder.handle.name}</b> ({folder.kind === "local" ? "on this Surface" : "in OneDrive"})
            </p>
            {perm === "granted" ? (
              <>
                <p className="mt-1 text-muted-foreground">
                  {saved
                    ? `The test file has been saved ${saved.saveCount} time(s). Last save: ${saved.lastSaved}.`
                    : "No test file in this folder yet."}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button variant="secondary" onClick={() => doSave()}>
                    Save again
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={async () => {
                      await forgetFolder();
                      setFolder(undefined);
                      setSaved(null);
                    }}
                  >
                    Forget this folder
                  </Button>
                </div>
              </>
            ) : (
              <>
                <p className="mt-1">Lumos needs your OK to use this folder again.</p>
                <Button className="mt-3" onClick={reconnect}>
                  Allow folder
                </Button>
              </>
            )}
            {folderError && <p className="mt-2 text-destructive">{folderError}</p>}
          </section>
        )}

        <Card step={4} title="Close and reopen" result={r("permission")}>
          <p>
            Close the Lumos window completely (and any Edge tab showing Lumos). Then open Lumos again from the Start menu.
            This checks whether it remembers your folder without asking again.
          </p>
          <p className="text-muted-foreground">
            If it asks, tap <b>Allow folder</b> above. If Edge offers <b>Allow on every visit</b>, pick that, then close and
            reopen once more to see if it sticks.
          </p>
          <Detail result={r("permission")} />
        </Card>

        <Card step={5} title="Take a photo" result={r("camera")}>
          <p>This opens Lumos's own camera screen. Point it at anything and press the big button.</p>
          {!cameraOn && (
            <Button onClick={startCamera}>
              <Camera className="h-4 w-4" /> Open camera
            </Button>
          )}
          {cameraOn && (
            <div className="space-y-3">
              <video ref={videoRef} autoPlay playsInline muted className="w-full rounded-lg bg-black" />
              <div className="flex gap-2">
                <button
                  aria-label="Take photo"
                  onClick={capture}
                  className="h-16 w-16 rounded-full border-4 border-primary bg-white shadow-md active:scale-95"
                />
                <Button variant="secondary" onClick={stopCamera}>
                  Cancel
                </Button>
              </div>
            </div>
          )}
          {cameraMsg && <p className="text-destructive">{cameraMsg}</p>}
          {photoUrl && <img src={photoUrl} alt="Test photo" className="max-h-64 rounded-lg border border-border" />}
          <Detail result={r("camera")} />
          <Detail result={r("photoSave")} />
        </Card>

        <Card step={6} title="Old app's photo button (comparison)" result={r("oldCamera")}>
          <p>This is the photo button the old app used. Tap it and see what opens, then tell us below.</p>
          <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg bg-secondary px-4 text-sm font-medium">
            <Camera className="h-4 w-4" /> Old-style "Take photo"
            <input
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onClick={() => setOldTried(true)}
              onChange={() => setOldTried(true)}
            />
          </label>
          {oldTried && (
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={() => oldReport("pass", "It opened the camera.")}>
                It opened the camera
              </Button>
              <Button variant="secondary" onClick={() => oldReport("warn", "It opened a file browser, not the camera.")}>
                It opened a file browser
              </Button>
            </div>
          )}
          <Detail result={r("oldCamera")} />
        </Card>

        <Card step={7} title="Get location" result={r("location")}>
          <p>
            Wi-Fi needs to be on for this (the Surface has no GPS, so Windows estimates location from nearby Wi-Fi). Try it
            at the office and, if you can, at a site on your phone's hotspot.
          </p>
          <Button onClick={locate} disabled={locating}>
            <MapPin className="h-4 w-4" /> {locating ? "Finding location…" : "Get location"}
          </Button>
          {coords && (
            <p>
              {coords.lat.toFixed(6)}, {coords.lng.toFixed(6)} (±{coords.acc} m){" "}
              <a
                className="text-primary underline"
                href={`https://www.google.com/maps?q=${coords.lat},${coords.lng}`}
                target="_blank"
                rel="noreferrer"
              >
                View on Google Maps
              </a>
            </p>
          )}
          {locMsg && <p className="text-destructive">{locMsg}</p>}
          <Detail result={r("location")} />
        </Card>

        <Card step={8} title="Work with Wi-Fi off" result={r("offline")}>
          <p>
            {ready
              ? "✅ Lumos is saved on this Surface and ready to work offline."
              : "⏳ Lumos is still saving itself for offline use. Wait a few seconds."}
          </p>
          <p>
            Turn Wi-Fi off (Action Center, or the Wi-Fi icon by the clock). Close Lumos and open it again from the Start
            menu. If this page appears, it works. Try saving again (step 2's <b>Save again</b>) while offline too. Then turn
            Wi-Fi back on.
          </p>
          <Detail result={r("offline")} />
        </Card>

        <section className="rounded-lg border border-border bg-card p-5 text-sm">
          <h2 className="mb-2 text-lg font-semibold">Results</h2>
          <p className="mb-3 text-muted-foreground">
            When you're done, press <b>Copy results</b> and paste them into your reply. They include your browser version
            and screen size, nothing else about your Surface.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button onClick={copyResults}>
              <Copy className="h-4 w-4" /> Copy results
            </Button>
            <Button variant="secondary" onClick={() => confirm("Clear all test results?") && reset()}>
              <RotateCcw className="h-4 w-4" /> Clear results
            </Button>
          </div>
          {copied && <p className="mt-2">{copied}</p>}
          <textarea readOnly value={resultsText()} className="mt-3 h-48 w-full rounded-md border border-border bg-background p-2 font-mono text-xs" />
        </section>

        <p className="pb-6 text-center text-xs text-muted-foreground">Lumos {VERSION}</p>
      </main>
    </div>
  );
}
