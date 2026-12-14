import { useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import {
  Building2,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Clock,
  FileSpreadsheet,
  FileUp,
  Layers,
  Lightbulb,
  PlusCircle,
  Search,
  X,
  Zap,
} from "lucide-react";
import { useData } from "@/contexts/DataContext";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/NativeSelect";
import { dashboardStats, formatKwh, sortAndSearchSites, totalKwh, type SiteSort } from "@/domain/rules";
import { ExportDialog } from "@/components/ExportDialog";
import { useToast } from "@/components/Toast";
import { exportAllCsv, exportAllXlsx } from "@/export/actions";
import { mergeImportedAudit, parseAuditPackage } from "@/domain/auditPackage";
import { formatDate } from "@/lib/format";

const SORT_KEY = "lumos-dashboard-sort";

export default function Dashboard() {
  const { data, store, update, setProblem } = useData();
  const navigate = useNavigate();
  const toast = useToast();
  const [exportOpen, setExportOpen] = useState(false);
  const [importing, setImporting] = useState(false);
  const importInput = useRef<HTMLInputElement>(null);

  async function importAudit(file: File | undefined) {
    if (!file || !store) return;
    setImporting(true);
    try {
      const pkg = parseAuditPackage(new Uint8Array(await file.arrayBuffer()));
      const paths = new Map<string, string>();
      for (const [oldPath, bytes] of pkg.photos) {
        paths.set(oldPath, await store.savePhoto(new Blob([bytes as BlobPart], { type: "image/jpeg" }), "imported"));
      }
      let siteId = "";
      let name = "";
      const ok = await update((d) => {
        const r = mergeImportedAudit(d, pkg, paths);
        siteId = r.site.id;
        name = r.site.name;
        return r.data;
      });
      if (ok) {
        toast({ message: `Imported "${name}" with ${pkg.entries.length} entries and ${pkg.photos.size} photos.` });
        navigate(`/site/${siteId}`);
      }
    } catch (e) {
      setProblem((e as Error).message || "That file couldn't be imported.");
    } finally {
      setImporting(false);
      if (importInput.current) importInput.current.value = "";
    }
  }
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<SiteSort>(() => (localStorage.getItem(SORT_KEY) as SiteSort) || "newest");
  const stats = dashboardStats(data.sites, data.entries);
  const sites = useMemo(() => sortAndSearchSites(data.sites, search, sort), [data.sites, search, sort]);

  const bySite = useMemo(() => {
    const m = new Map<string, typeof data.entries>();
    for (const e of data.entries) m.set(e.siteId, [...(m.get(e.siteId) ?? []), e]);
    return m;
  }, [data.entries]);


  const tiles = [
    { label: "Total Sites", value: stats.totalSites, icon: Building2, tone: "primary" },
    { label: "Completed", value: stats.completed, icon: CheckCircle2, tone: "success" },
    { label: "In Progress", value: stats.inProgress, icon: Clock, tone: "warning" },
    { label: "Entries", value: stats.totalEntries, icon: Layers, tone: "accent" },
    { label: "Fixtures", value: stats.totalFixtures.toLocaleString("en-US"), icon: Lightbulb, tone: "accent" },
    { label: "Total kWh", value: formatKwh(stats.totalKwh) || "0", icon: Zap, tone: "primary" },
  ] as const;
  const toneBg = { primary: "bg-primary/10 text-primary", success: "bg-success/10 text-success", warning: "bg-warning/10 text-warning", accent: "bg-accent/10 text-accent" };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Lighting Audit Dashboard</h1>
          <p className="text-muted-foreground mt-1">Manage and track your lighting audits</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => importInput.current?.click()} disabled={importing}>
            <FileUp className="h-4 w-4" />
            <span className="hidden sm:inline">{importing ? "Importing..." : "Import Audit"}</span>
          </Button>
          <input
            ref={importInput}
            type="file"
            accept=".zip,application/zip"
            className="hidden"
            aria-label="Import audit package"
            onChange={(e) => importAudit(e.target.files?.[0])}
          />
          <Button variant="outline" onClick={() => setExportOpen(true)} disabled={data.entries.length === 0}>
            <FileSpreadsheet className="h-4 w-4" />
            <span className="hidden sm:inline">Export All</span>
          </Button>
          <Button asChild>
            <Link to="/new-audit">
              <PlusCircle className="h-4 w-4" />
              <span>New Audit</span>
            </Link>
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
        {tiles.map((t) => (
          <Card key={t.label} className="py-5">
            <CardContent className="px-5">
              <div className="flex items-center gap-3">
                <div className={`p-2 rounded-lg ${toneBg[t.tone]}`}>
                  <t.icon className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-2xl font-bold truncate">{t.value}</p>
                  <p className="text-xs text-muted-foreground">{t.label}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Audit Sites</CardTitle>
          <CardDescription>Tap a site to view details and manage entries</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {data.sites.length > 0 && (
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search sites..."
                  className="pl-9"
                  aria-label="Search sites"
                />
                {search && (
                  <button
                    onClick={() => setSearch("")}
                    aria-label="Clear search"
                    className="absolute right-1 top-1/2 -translate-y-1/2 touch-target inline-flex items-center justify-center text-muted-foreground"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
              <div className="sm:w-48">
                <NativeSelect
                  aria-label="Sort sites"
                  value={sort}
                  placeholder="Sort"
                  onChange={(e) => {
                    const v = (e.target.value || "newest") as SiteSort;
                    setSort(v);
                    localStorage.setItem(SORT_KEY, v);
                  }}
                >
                  <option value="newest">Newest first</option>
                  <option value="oldest">Oldest first</option>
                  <option value="name">Name (A–Z)</option>
                </NativeSelect>
              </div>
            </div>
          )}

          {data.sites.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground">
              <Building2 className="h-12 w-12 mx-auto mb-4 opacity-50" />
              <p className="font-medium">No audit sites yet</p>
              <p className="text-sm mt-1">Start by creating your first lighting audit</p>
              <Button asChild className="mt-4">
                <Link to="/new-audit">
                  <PlusCircle className="h-4 w-4" />
                  Create New Audit
                </Link>
              </Button>
            </div>
          ) : sites.length === 0 ? (
            <p className="text-center py-8 text-muted-foreground">No sites match "{search}".</p>
          ) : (
            <div className="space-y-3">
              {sites.map((site) => {
                const entries = bySite.get(site.id) ?? [];
                const kwh = totalKwh(entries);
                const done = site.status === "Complete";
                return (
                  <Link
                    key={site.id}
                    to={`/site/${site.id}`}
                    className="flex items-center justify-between p-4 rounded-lg border bg-card hover:bg-secondary/50 transition-colors group"
                  >
                    <div className="flex items-center gap-4 min-w-0">
                      <div className={`p-2 rounded-lg ${done ? "bg-success/10" : "bg-warning/10"}`}>
                        <Building2 className={`h-5 w-5 ${done ? "text-success" : "text-warning"}`} />
                      </div>
                      <div className="min-w-0">
                        <p className="font-medium truncate">{site.name}</p>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground mt-0.5">
                          <span className="flex items-center gap-1">
                            <Calendar className="h-3.5 w-3.5" />
                            {formatDate(site.createdAt)}
                          </span>
                          <span className="flex items-center gap-1">
                            <Lightbulb className="h-3.5 w-3.5" />
                            {entries.length} {entries.length === 1 ? "entry" : "entries"}
                          </span>
                          {kwh > 0 && (
                            <span className="flex items-center gap-1 text-primary">
                              <Zap className="h-3.5 w-3.5" />
                              {formatKwh(kwh)} kWh
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <Badge className={done ? "bg-success text-success-foreground" : "bg-warning text-warning-foreground"}>
                        {site.status}
                      </Badge>
                      <ChevronRight className="h-5 w-5 text-muted-foreground group-hover:text-foreground transition-colors" />
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
      <ExportDialog
        open={exportOpen}
        onOpenChange={setExportOpen}
        title="Export all audits"
        description="Every entry from every site, with the site's name, status and date on each row."
        onError={setProblem}
        choices={[
          { id: "xlsx", icon: "excel", label: "Excel spreadsheet (.xlsx)", description: "All entries plus a Sites summary sheet.", run: () => exportAllXlsx(data) },
          { id: "csv", icon: "csv", label: "CSV file", description: "Plain table that opens in any spreadsheet program.", run: () => exportAllCsv(data) },
        ]}
      />
    </div>
  );
}
