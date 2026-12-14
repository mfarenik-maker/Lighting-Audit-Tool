import { useEffect, useRef, useState } from "react";
import { RefreshCw, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toJpeg } from "@/lib/photos";

const isRear = (label: string) => /rear|back|world|environment/i.test(label);

/** Full-screen camera with a big shutter button. Prefers the rear camera. */
export function CameraDialog({ open, onClose, onPhoto }: { open: boolean; onClose: () => void; onPhoto: (b: Blob) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [flash, setFlash] = useState(false);

  const stop = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  };

  async function start(deviceId?: string) {
    setError("");
    stop();
    const open = (id?: string) =>
      navigator.mediaDevices.getUserMedia({
        video: {
          ...(id ? { deviceId: { exact: id } } : { facingMode: { ideal: "environment" } }),
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
        audio: false,
      });
    try {
      let stream = await open(deviceId);
      const list = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === "videoinput");
      setCameras(list);
      const rear = list.find((d) => isRear(d.label));
      if (!deviceId && rear && !isRear(stream.getVideoTracks()[0]?.label ?? "")) {
        stream.getTracks().forEach((t) => t.stop());
        stream = await open(rear.deviceId);
      }
      streamRef.current = stream;
      if (videoRef.current) videoRef.current.srcObject = stream;
    } catch (e) {
      const name = (e as DOMException).name;
      setError(
        name === "NotAllowedError"
          ? "Camera permission is blocked. Check Windows Settings > Privacy & security > Camera, or use Choose from files."
          : name === "NotFoundError"
            ? "No camera was found. Use Choose from files instead."
            : "The camera couldn't start. It may be in use by another app.",
      );
    }
  }

  useEffect(() => {
    if (open) start();
    return stop;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  function switchCamera() {
    const currentId = streamRef.current?.getVideoTracks()[0]?.getSettings().deviceId;
    const i = cameras.findIndex((c) => c.deviceId === currentId);
    start(cameras[(i + 1) % cameras.length]?.deviceId);
  }

  async function capture() {
    const v = videoRef.current;
    if (!v || !v.videoWidth || busy) return;
    setBusy(true);
    setFlash(true);
    setTimeout(() => setFlash(false), 150);
    try {
      onPhoto(await toJpeg(v, v.videoWidth, v.videoHeight));
    } finally {
      setBusy(false);
    }
  }

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 bg-black flex flex-col" role="dialog" aria-label="Camera">
      <div className="relative flex-1 min-h-0">
        <video ref={videoRef} autoPlay playsInline muted className="absolute inset-0 h-full w-full object-contain" />
        {flash && <div className="absolute inset-0 bg-white/60" />}
        {error && (
          <div className="absolute inset-0 flex items-center justify-center p-6">
            <p className="max-w-md text-center text-white">{error}</p>
          </div>
        )}
      </div>
      <div className="flex items-center justify-between gap-4 px-6 py-4 bg-black">
        <Button variant="secondary" size="lg" onClick={onClose}>
          <X className="h-5 w-5" /> Done
        </Button>
        <button
          aria-label="Take photo"
          onClick={capture}
          disabled={!!error || busy}
          className="h-20 w-20 rounded-full border-4 border-white bg-white/90 active:scale-95 disabled:opacity-40"
        />
        <Button variant="secondary" size="lg" onClick={switchCamera} disabled={cameras.length < 2} aria-label="Switch camera">
          <RefreshCw className="h-5 w-5" /> <span className="hidden sm:inline">Switch</span>
        </Button>
      </div>
    </div>
  );
}
