import { AlertCircle, AlertTriangle, X } from "lucide-react";
import { useData } from "@/contexts/DataContext";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export function ProblemBanner() {
  const { problem, clearProblem } = useData();
  if (!problem) return null;
  return (
    <div
      role="alert"
      className="mb-4 flex items-start gap-3 text-sm text-destructive bg-destructive/10 border border-destructive/20 rounded-md p-3"
    >
      <AlertCircle className="h-5 w-5 mt-0.5 shrink-0" />
      <span className="flex-1">{problem}</span>
      <button onClick={clearProblem} aria-label="Dismiss" className="touch-target inline-flex items-center justify-center -m-2">
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

/** Shown when the data file was changed outside Lumos (e.g. OneDrive synced a different copy). */
export function ConflictDialog() {
  const { conflict, resolveConflict } = useData();
  return (
    <Dialog open={conflict} onOpenChange={(open) => !open && resolveConflict("reload")}>
      <DialogContent>
        <DialogHeader>
          <div className="mx-auto p-3 bg-warning/10 rounded-full w-fit mb-2">
            <AlertTriangle className="h-8 w-8 text-warning" />
          </div>
          <DialogTitle className="text-center">Your data file changed somewhere else</DialogTitle>
          <DialogDescription className="text-center">
            Since Lumos opened it, the data file was changed by something else, such as OneDrive syncing a copy
            from another computer. Your last change has <strong>not</strong> been saved yet.
          </DialogDescription>
        </DialogHeader>
        <div className="text-sm space-y-2 text-muted-foreground">
          <p>
            <strong className="text-foreground">Load the other version</strong>: use what's in the file now. Your last
            change is dropped, and you can redo it.
          </p>
          <p>
            <strong className="text-foreground">Keep my version</strong>: save over the file. The other version is kept
            in today's backup in the backups folder.
          </p>
        </div>
        <DialogFooter className="flex-col sm:flex-row gap-2">
          <Button variant="outline" className="flex-1" onClick={() => resolveConflict("reload")}>
            Load the other version
          </Button>
          <Button className="flex-1" onClick={() => resolveConflict("overwrite")}>
            Keep my version
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
