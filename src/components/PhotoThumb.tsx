import { useEffect, useState } from "react";
import { ImageOff } from "lucide-react";
import { useData } from "@/contexts/DataContext";
import { cn } from "@/lib/utils";

/** Shows a photo from the data folder (path) or a new, not-yet-saved photo (blob). */
export function PhotoImg({ path, blob, className, alt = "Fixture photo" }: { path?: string; blob?: Blob; className?: string; alt?: string }) {
  const { store } = useData();
  const [url, setUrl] = useState("");
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    let revoke = "";
    let cancelled = false;
    (async () => {
      const b = blob ?? (path && store ? await store.readPhoto(path).catch(() => null) : null);
      if (cancelled) return;
      if (!b) return setMissing(true);
      revoke = URL.createObjectURL(b);
      setUrl(revoke);
    })();
    return () => {
      cancelled = true;
      if (revoke) URL.revokeObjectURL(revoke);
    };
  }, [path, blob, store]);

  if (missing) {
    return (
      <div className={cn("flex flex-col items-center justify-center gap-1 bg-muted text-muted-foreground text-xs", className)}>
        <ImageOff className="h-6 w-6" />
        Photo not found
      </div>
    );
  }
  if (!url) return <div className={cn("bg-muted animate-pulse", className)} />;
  return <img src={url} alt={alt} className={className} draggable={false} />;
}
