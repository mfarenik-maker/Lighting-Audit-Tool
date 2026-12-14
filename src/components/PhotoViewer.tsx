import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, X, ZoomIn, ZoomOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PhotoImg } from "@/components/PhotoThumb";

export interface ViewerPhoto {
  key: string;
  path?: string;
  blob?: Blob;
}

/**
 * Full-screen photo viewer. Swipe left/right (or use the arrows or keyboard) to move between photos,
 * tap the zoom button to see full size and drag around.
 */
export function PhotoViewer({
  photos,
  startIndex = 0,
  title,
  onClose,
}: {
  photos: ViewerPhoto[];
  startIndex?: number;
  title?: string;
  onClose: () => void;
}) {
  const [index, setIndex] = useState(startIndex);
  const [zoom, setZoom] = useState(false);
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const count = photos.length;
  const go = (step: number) => {
    setZoom(false);
    setIndex((i) => (i + step + count) % count);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowRight" && count > 1) go(1);
      else if (e.key === "ArrowLeft" && count > 1) go(-1);
    };
    window.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count, onClose]);

  if (count === 0) return null;
  const photo = photos[Math.min(index, count - 1)];

  return (
    <div className="fixed inset-0 z-50 bg-black text-white flex flex-col" role="dialog" aria-modal="true" aria-label="Photo viewer">
      <div className="flex items-center gap-2 px-3 py-2">
        <div className="flex-1 min-w-0">
          {title && <p className="truncate font-medium">{title}</p>}
          <p className="text-xs text-white/60 truncate">
            {count > 1 ? `Photo ${index + 1} of ${count}` : "Photo"}
            {photo.path ? ` · ${photo.path}` : ""}
          </p>
        </div>
        <Button variant="ghost" size="icon" className="text-white hover:bg-white/10 hover:text-white" onClick={() => setZoom((z) => !z)} aria-label={zoom ? "Fit to screen" : "Zoom in"}>
          {zoom ? <ZoomOut className="h-5 w-5" /> : <ZoomIn className="h-5 w-5" />}
        </Button>
        <Button variant="ghost" size="icon" className="text-white hover:bg-white/10 hover:text-white" onClick={onClose} aria-label="Close photo viewer">
          <X className="h-6 w-6" />
        </Button>
      </div>

      <div
        className={zoom ? "relative flex-1 min-h-0 overflow-auto" : "relative flex-1 min-h-0 overflow-hidden touch-pan-y"}
        onPointerDown={(e) => {
          if (zoom || (e.target as HTMLElement).closest("button")) return;
          swipe.current = { x: e.clientX, y: e.clientY };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerCancel={() => (swipe.current = null)}
        onPointerUp={(e) => {
          const s = swipe.current;
          swipe.current = null;
          if (!s || zoom || count < 2) return;
          const dx = e.clientX - s.x;
          if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(e.clientY - s.y)) go(dx < 0 ? 1 : -1);
        }}
        onDoubleClick={() => setZoom((z) => !z)}
      >
        <PhotoImg
          key={photo.key}
          path={photo.path}
          blob={photo.blob}
          className={zoom ? "max-w-none select-none" : "absolute inset-0 h-full w-full object-contain select-none"}
        />
        {count > 1 && !zoom && (
          <>
            <button
              onClick={() => go(-1)}
              aria-label="Previous photo"
              className="absolute left-2 top-1/2 -translate-y-1/2 h-14 w-14 rounded-full bg-black/50 flex items-center justify-center hover:bg-black/70"
            >
              <ChevronLeft className="h-8 w-8" />
            </button>
            <button
              onClick={() => go(1)}
              aria-label="Next photo"
              className="absolute right-2 top-1/2 -translate-y-1/2 h-14 w-14 rounded-full bg-black/50 flex items-center justify-center hover:bg-black/70"
            >
              <ChevronRight className="h-8 w-8" />
            </button>
          </>
        )}
      </div>

      {count > 1 && (
        <div className="flex justify-center gap-2 py-3" aria-hidden>
          {photos.map((p, i) => (
            <span key={p.key} className={`h-2 w-2 rounded-full ${i === index ? "bg-white" : "bg-white/30"}`} />
          ))}
        </div>
      )}
    </div>
  );
}
