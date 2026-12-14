import { useState } from "react";
import { FileArchive, FileSpreadsheet, FileText, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export interface ExportChoice {
  id: string;
  label: string;
  description: string;
  icon: "excel" | "csv" | "package";
  run: () => Promise<void> | void;
}

const ICONS = { excel: FileSpreadsheet, csv: FileText, package: FileArchive };

/** A short list of export formats. Each choice builds the file and downloads it. */
export function ExportDialog({
  open,
  onOpenChange,
  title,
  description,
  choices,
  onError,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  description: string;
  choices: ExportChoice[];
  onError: (message: string) => void;
}) {
  const [busy, setBusy] = useState("");

  return (
    <Dialog open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          {choices.map((c) => {
            const Icon = ICONS[c.icon];
            return (
              <Button
                key={c.id}
                variant="outline"
                className="w-full h-auto min-h-14 justify-start text-left py-3 whitespace-normal"
                disabled={!!busy}
                onClick={async () => {
                  setBusy(c.id);
                  try {
                    await c.run();
                    onOpenChange(false);
                  } catch (e) {
                    onError(`The export didn't work: ${(e as Error).message || "unknown problem"}.`);
                  } finally {
                    setBusy("");
                  }
                }}
              >
                {busy === c.id ? <Loader2 className="h-5 w-5 animate-spin shrink-0" /> : <Icon className="h-5 w-5 shrink-0" />}
                <span>
                  <span className="block font-medium">{c.label}</span>
                  <span className="block text-xs text-muted-foreground font-normal">{c.description}</span>
                </span>
              </Button>
            );
          })}
        </div>
        <p className="text-xs text-muted-foreground">Files are saved to your Downloads folder.</p>
      </DialogContent>
    </Dialog>
  );
}
