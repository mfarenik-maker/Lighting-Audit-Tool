import { useEffect, useState } from "react";
import { ArrowRightLeft, Check, Clock, FolderOpen, FolderPlus, HardDrive, Moon, Settings as SettingsIcon, Sun, Zap } from "lucide-react";
import { useTheme, type Theme } from "@/contexts/ThemeContext";
import { useData } from "@/contexts/DataContext";
import { useToast } from "@/components/Toast";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

const themeOptions: { value: Theme; label: string; icon: typeof Sun; description: string }[] = [
  { value: "light", label: "Light", icon: Sun, description: "Clean and bright for outdoor visibility" },
  { value: "dark", label: "Dark", icon: Moon, description: "Easy on the eyes in low light" },
  { value: "retro", label: "Cyberpunk", icon: Zap, description: "Neon-soaked dystopian vibes" },
];

export default function Settings() {
  const { theme, setTheme } = useTheme();
  const { data, store, folderName, recentFolders, openFolder, createFolder, switchToFolder, moveToFolder } = useData();
  const toast = useToast();
  const [backups, setBackups] = useState<string[]>([]);
  const [moving, setMoving] = useState(false);

  useEffect(() => {
    store?.listBackups().then(setBackups).catch(() => setBackups([]));
  }, [store, data]);

  // The first recent folder is the one in use.
  const others = recentFolders.slice(1);

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <div className="bg-primary/10 p-2 rounded-lg">
          <SettingsIcon className="h-6 w-6 text-primary" />
        </div>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Settings</h1>
          <p className="text-muted-foreground text-sm">Customize your Lumos experience</p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            {theme === "dark" ? <Moon className="h-5 w-5" /> : theme === "retro" ? <Zap className="h-5 w-5" /> : <Sun className="h-5 w-5" />}
            Appearance
          </CardTitle>
          <CardDescription>Choose your preferred theme</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 sm:grid-cols-3">
            {themeOptions.map((o) => {
              const Icon = o.icon;
              const selected = theme === o.value;
              return (
                <button
                  key={o.value}
                  onClick={() => setTheme(o.value)}
                  className={cn(
                    "flex flex-col items-center gap-2 p-4 rounded-lg border-2 transition-all touch-target",
                    selected ? "border-primary bg-primary/10" : "border-border hover:border-primary/50 hover:bg-secondary/50",
                  )}
                  aria-label={`Select ${o.label} theme`}
                  aria-pressed={selected}
                >
                  <div className={cn("p-3 rounded-full", selected ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")}>
                    <Icon className="h-6 w-6" />
                  </div>
                  <div className="text-center">
                    <Label className="text-base font-medium cursor-pointer">{o.label}</Label>
                    <p className="text-xs text-muted-foreground mt-1">{o.description}</p>
                  </div>
                  {selected && (
                    <div className="flex items-center gap-1 text-xs text-primary font-medium">
                      <Check className="h-3 w-3" />
                      Active
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <HardDrive className="h-5 w-5" />
            Data Folder
          </CardTitle>
          <CardDescription>Where Lumos saves your audits, photos and backups</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="p-3 bg-muted rounded-lg text-sm space-y-1">
            <p>
              In use: <strong>{folderName}</strong>
            </p>
            <p className="text-muted-foreground">
              {data.sites.length} {data.sites.length === 1 ? "audit" : "audits"}, {data.entries.length}{" "}
              {data.entries.length === 1 ? "entry" : "entries"} · {backups.length} daily{" "}
              {backups.length === 1 ? "backup" : "backups"}
              {backups[0] ? ` (latest ${backups[0].slice(16, 26)})` : ""}
            </p>
            <p className="text-muted-foreground text-xs">
              Inside: lighting-audits.json (your data), photos/, and backups/ (one copy per day you make changes, last 30
              kept).
            </p>
          </div>
          <div className="grid gap-2 sm:grid-cols-3">
            <Button variant="outline" onClick={openFolder}>
              <FolderOpen className="h-4 w-4" /> Open a different folder
            </Button>
            <Button variant="outline" onClick={createFolder}>
              <FolderPlus className="h-4 w-4" /> Create a new folder
            </Button>
            <Button
              variant="outline"
              disabled={moving}
              onClick={async () => {
                setMoving(true);
                const ok = await moveToFolder();
                setMoving(false);
                if (ok) toast({ message: "Your data was copied and Lumos is now using the new folder. The old folder was left as it was." });
              }}
            >
              <ArrowRightLeft className="h-4 w-4" /> {moving ? "Moving..." : "Move my data to another folder"}
            </Button>
          </div>
          {others.length > 0 && (
            <div className="space-y-2">
              <p className="text-sm font-medium flex items-center gap-2">
                <Clock className="h-4 w-4" /> Recent folders
              </p>
              {others.map((h, i) => (
                <div key={`${h.name}-${i}`} className="flex items-center justify-between gap-3 rounded-lg border p-2 pl-3">
                  <span className="text-sm truncate">{h.name}</span>
                  <Button variant="secondary" size="sm" onClick={() => switchToFolder(h)}>
                    Switch to this
                  </Button>
                </div>
              ))}
            </div>
          )}
          <p className="text-xs text-muted-foreground">
            Using OneDrive? Right-click the data folder in File Explorer and choose <strong>Always keep on this device</strong>{" "}
            so Lumos can open it with no internet.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>About Lumos</CardTitle>
          <CardDescription>A touch-friendly lighting audit tool</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="text-sm text-muted-foreground space-y-1">
            <p>Version {__APP_VERSION__}</p>
            <p>Your audits stay in your data folder. Nothing is sent anywhere.</p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
