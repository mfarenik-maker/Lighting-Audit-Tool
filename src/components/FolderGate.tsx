import type { ReactNode } from "react";
import { FolderOpen, FolderPlus, Lightbulb, Loader2, ShieldCheck } from "lucide-react";
import { useData } from "@/contexts/DataContext";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

/** Shows the screens only once a data folder is open; otherwise helps set one up. */
export function FolderGate({ children }: { children: ReactNode }) {
  const { status, folderName, createFolder, openFolder, reconnect } = useData();

  if (status === "ready") return <>{children}</>;

  if (status === "loading") {
    return (
      <div className="flex justify-center py-24 text-muted-foreground">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    );
  }

  if (status === "unsupported") {
    return (
      <Card className="max-w-lg mx-auto">
        <CardHeader>
          <CardTitle>Please open Lumos in Microsoft Edge</CardTitle>
          <CardDescription>
            This browser can't save to a folder on your computer, which Lumos needs. Open this page in Microsoft Edge
            (or Google Chrome) instead.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  if (status === "reconnect") {
    return (
      <Card className="max-w-lg mx-auto">
        <CardHeader className="text-center">
          <div className="mx-auto p-3 bg-primary/10 rounded-full w-fit mb-2">
            <ShieldCheck className="h-8 w-8 text-primary" />
          </div>
          <CardTitle className="text-xl">Allow Lumos to use your data folder</CardTitle>
          <CardDescription>
            Lumos needs your OK to open <strong>{folderName}</strong> again. If Edge offers "Allow on every visit," choose
            that so it doesn't ask next time.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <Button size="lg" className="w-full" onClick={reconnect}>
            Allow and open
          </Button>
          <Button variant="outline" className="w-full" onClick={openFolder}>
            Open a different folder
          </Button>
        </CardContent>
      </Card>
    );
  }

  // First run (or the old folder is gone).
  return (
    <Card className="max-w-lg mx-auto">
      <CardHeader className="text-center">
        <div className="mx-auto p-3 bg-primary/10 rounded-full w-fit mb-2">
          <Lightbulb className="h-8 w-8 text-primary" />
        </div>
        <CardTitle className="text-xl">Welcome to Lumos</CardTitle>
        <CardDescription>
          Lumos saves your audits in a folder you choose: on this Surface, or inside your OneDrive folder so it's backed
          up. If you use OneDrive, right-click the folder later and choose "Always keep on this device" so it works
          offline.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <Button size="lg" className="w-full" onClick={createFolder}>
          <FolderPlus className="h-5 w-5" />
          Create a new data folder
        </Button>
        <p className="text-xs text-muted-foreground text-center">
          In the window that opens, make a new folder (for example "Lumos Data"), open it, and click Select folder.
        </p>
        <Button size="lg" variant="outline" className="w-full" onClick={openFolder}>
          <FolderOpen className="h-5 w-5" />
          Open an existing data folder
        </Button>
      </CardContent>
    </Card>
  );
}
