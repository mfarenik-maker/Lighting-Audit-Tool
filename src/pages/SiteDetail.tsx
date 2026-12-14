import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  Filter,
  Image as ImageIcon,
  Lightbulb,
  Pencil,
  PieChart as PieChartIcon,
  PlusCircle,
  RotateCcw,
  Search,
  Trash2,
  X,
  Zap,
} from "lucide-react";
import { useData } from "@/contexts/DataContext";
import { useToast } from "@/components/Toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import PieChart, { PieLegend } from "@/components/pie-chart";
import { NativeSelect } from "@/components/NativeSelect";
import { PhotoViewer } from "@/components/PhotoViewer";
import type { Entry } from "@/domain/model";
import { deleteEntry, deleteSite, entriesForSite, findSite, restoreEntry, setSiteStatus, updateSite } from "@/domain/ops";
import {
  entryKwh,
  filterEntries,
  filterOptions,
  fixtureSummary,
  fixturesByType,
  formatKwh,
  isFiltering,
  lampsByType,
  NO_FILTERS,
  totalKwh,
  type EntryFilters,
} from "@/domain/rules";
import { ExportDialog } from "@/components/ExportDialog";
import { exportAuditPackage, exportSiteCsv, exportSiteXlsx } from "@/export/actions";
import { formatDate, numText, parseNum } from "@/lib/format";

const FIXTURE_COLORS = ["#6366f1", "#22c55e", "#f59e0b", "#ef4444", "#06b6d4", "#a855f7", "#ec4899", "#84cc16", "#0ea5e9", "#f97316", "#14b8a6", "#eab308", "#8b5cf6"];
const LAMP_COLORS = ["#f59e0b", "#6366f1", "#22c55e", "#ef4444", "#06b6d4", "#a855f7", "#ec4899", "#84cc16", "#0ea5e9"];

const FILTER_SELECTS = [
  ["generalLocation", "General Location"],
  ["fixtureType", "Fixture Type"],
  ["lampType", "Lamp Type"],
  ["mountingType", "Mounting Type"],
  ["ceilingType", "Ceiling Type"],
] as const;

/** Filters are remembered per site while Lumos is open, so editing an entry and coming back keeps them. */
function useRememberedFilters(siteId: string) {
  const key = `lumos-filters-${siteId}`;
  const [filters, setFilters] = useState<EntryFilters>(() => {
    try {
      return { ...NO_FILTERS, ...JSON.parse(sessionStorage.getItem(key) ?? "{}") };
    } catch {
      return NO_FILTERS;
    }
  });
  useEffect(() => sessionStorage.setItem(key, JSON.stringify(filters)), [key, filters]);
  return [filters, setFilters] as const;
}

export default function SiteDetail() {
  const { siteId = "" } = useParams();
  const navigate = useNavigate();
  const { data, update, store, setProblem } = useData();
  const toast = useToast();
  const site = findSite(data, siteId);
  const entries = useMemo(() => entriesForSite(data, siteId), [data, siteId]);
  const [filters, setFilters] = useRememberedFilters(siteId);
  const filtered = useMemo(() => filterEntries(entries, filters), [entries, filters]);
  const filtering = isFiltering(filters);

  const [editOpen, setEditOpen] = useState(false);
  const [editName, setEditName] = useState("");
  const [editHours, setEditHours] = useState("");
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [photoEntry, setPhotoEntry] = useState<Entry | null>(null);
  const closeViewer = useCallback(() => setPhotoEntry(null), []);

  if (!site) {
    return (
      <div className="text-center py-12">
        <p className="text-muted-foreground">This audit wasn't found. It may have been deleted.</p>
        <Button asChild className="mt-4">
          <Link to="/">Back to Dashboard</Link>
        </Button>
      </div>
    );
  }

  const done = site.status === "Complete";
  const kwh = totalKwh(filtered);
  const fixtureData = fixturesByType(filtered);
  const lampData = lampsByType(filtered);
  const setFilter = (k: keyof EntryFilters, v: string) => setFilters((f) => ({ ...f, [k]: v }));
  const clearFilters = () => setFilters(NO_FILTERS);

  const editEntry = (e: Entry) => navigate(`/site/${siteId}/entry/${e.id}`);

  async function removeEntry(e: Entry) {
    let index = -1;
    const ok = await update((d) => {
      const r = deleteEntry(d, e.id);
      index = r.index;
      return r.data;
    });
    if (!ok) return;
    toast({
      message: `Deleted the entry for "${e.generalLocation}".`,
      actionLabel: "Undo",
      onAction: () => update((d) => restoreEntry(d, e, index)),
      onExpire: () => store?.deletePhotos(e.photos),
    });
  }

  async function removeSite() {
    let photos: string[] = [];
    const ok = await update((d) => {
      const r = deleteSite(d, siteId);
      photos = r.removedPhotos;
      return r.data;
    });
    setDeleteOpen(false);
    if (ok) {
      await store?.deletePhotos(photos).catch(() => {});
      navigate("/");
    }
  }

  async function saveDetails() {
    if (!editName.trim()) return;
    const ok = await update((d) => updateSite(d, siteId, { name: editName, defaultBurnHours: parseNum(editHours) }));
    if (ok) setEditOpen(false);
  }


  const MediaButton = ({ e }: { e: Entry }) =>
    e.photos.length > 0 ? (
      <Button variant="ghost" size="icon" onClick={() => setPhotoEntry(e)} title="View photos" aria-label="View photos">
        <ImageIcon className="h-4 w-4" />
        {e.photos.length > 1 && <span className="text-xs">{e.photos.length}</span>}
      </Button>
    ) : null;

  const RowActions = ({ e }: { e: Entry }) => (
    <div className="flex justify-end gap-1">
      <Button variant="ghost" size="icon" onClick={() => editEntry(e)} title="Edit entry" aria-label="Edit entry">
        <Pencil className="h-4 w-4" />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        className="text-destructive hover:text-destructive"
        onClick={() => removeEntry(e)}
        title="Delete entry"
        aria-label="Delete entry"
      >
        <Trash2 className="h-4 w-4" />
      </Button>
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4">
        <Link to="/" className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground w-fit touch-target">
          <ArrowLeft className="h-4 w-4" />
          Back to Dashboard
        </Link>
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-2xl font-bold tracking-tight break-words">{site.name}</h1>
              <Button
                variant="ghost"
                size="icon"
                className="text-muted-foreground hover:text-foreground"
                onClick={() => {
                  setEditName(site.name);
                  setEditHours(numText(site.defaultBurnHours));
                  setEditOpen(true);
                }}
                title="Rename audit"
                aria-label="Rename audit"
              >
                <Pencil className="h-4 w-4" />
              </Button>
              <Badge className={done ? "bg-success text-success-foreground" : "bg-warning text-warning-foreground"}>
                {site.status}
              </Badge>
            </div>
            <p className="text-muted-foreground mt-1">
              Created {formatDate(site.createdAt)} · {entries.length} fixture {entries.length === 1 ? "entry" : "entries"}
              {site.defaultBurnHours != null && ` · Default burn hours ${site.defaultBurnHours.toLocaleString("en-US")}`}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setExportOpen(true)}>
              <FileSpreadsheet className="h-4 w-4" />
              <span className="hidden sm:inline">Export{filtering ? " Filtered" : ""}</span>
            </Button>
            <Button variant="outline" onClick={() => update((d) => setSiteStatus(d, siteId, done ? "In Progress" : "Complete"))}>
              {done ? <RotateCcw className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}
              <span className="hidden sm:inline">{done ? "Reopen" : "Mark Complete"}</span>
            </Button>
            <Button
              variant="outline"
              className="text-destructive hover:text-destructive hover:bg-destructive/10"
              onClick={() => setDeleteOpen(true)}
            >
              <Trash2 className="h-4 w-4" />
              <span className="hidden sm:inline">Delete Audit</span>
            </Button>
            <Button asChild>
              <Link to={`/site/${siteId}/entry`}>
                <PlusCircle className="h-4 w-4" />
                Add Entry
              </Link>
            </Button>
          </div>
        </div>
      </div>

      {kwh > 0 && (
        <Card className="bg-gradient-to-r from-primary/10 to-primary/5 border-primary/20 py-5">
          <CardContent>
            <div className="flex items-center gap-4">
              <div className="p-3 bg-primary/20 rounded-full">
                <Zap className="h-6 w-6 text-primary" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">{filtering ? "Filtered Energy Usage" : "Total Energy Usage"}</p>
                <p className="text-3xl font-bold text-primary">{formatKwh(kwh)} kWh</p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Lightbulb className="h-5 w-5" />
            Lighting Entries
          </CardTitle>
          <CardDescription>All fixture data for this site · Tap an entry to edit</CardDescription>
        </CardHeader>
        <CardContent>
          {entries.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground">
              <Lightbulb className="h-12 w-12 mx-auto mb-4 opacity-50" />
              <p className="font-medium">No entries yet</p>
              <p className="text-sm mt-1">Add your first lighting fixture entry</p>
              <Button asChild className="mt-4">
                <Link to={`/site/${siteId}/entry`}>
                  <PlusCircle className="h-4 w-4" />
                  Add First Entry
                </Link>
              </Button>
            </div>
          ) : (
            <>
              <div className="mb-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                  <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
                    <Input
                      value={filters.search}
                      onChange={(e) => setFilter("search", e.target.value)}
                      placeholder="Search location, fixture, notes..."
                      className="pl-9"
                      aria-label="Search entries"
                    />
                    {filters.search && (
                      <button
                        type="button"
                        onClick={() => setFilter("search", "")}
                        className="absolute right-1 top-1/2 -translate-y-1/2 touch-target inline-flex items-center justify-center text-muted-foreground"
                        aria-label="Clear search"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Filter className="h-4 w-4" />
                    <span>
                      Showing <span className="font-medium text-foreground">{filtered.length}</span> of {entries.length}
                    </span>
                  </div>
                  {filtering && (
                    <Button variant="outline" size="sm" onClick={clearFilters} className="shrink-0">
                      <X className="h-4 w-4" />
                      Clear filters
                    </Button>
                  )}
                </div>
                <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3">
                  {FILTER_SELECTS.map(([key, label]) => (
                    <div key={key} className="space-y-1">
                      <Label htmlFor={`filter-${key}`} className="text-xs text-muted-foreground">
                        {label}
                      </Label>
                      <NativeSelect
                        id={`filter-${key}`}
                        value={filters[key]}
                        onChange={(e) => setFilter(key, e.target.value)}
                        options={filterOptions(entries, key)}
                        placeholder="All"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {filtered.length === 0 ? (
                <div className="text-center py-12 text-muted-foreground">
                  <Filter className="h-10 w-10 mx-auto mb-3 opacity-50" />
                  <p className="font-medium">No entries match your filters</p>
                  <p className="text-sm mt-1">Try removing a filter or clearing your search.</p>
                  <Button variant="outline" className="mt-4" onClick={clearFilters}>
                    <X className="h-4 w-4" />
                    Clear filters
                  </Button>
                </div>
              ) : (
                <>
                  {/* Wide screens (Surface held sideways): table */}
                  <div className="hidden lg:block overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Location</TableHead>
                          <TableHead>Fixture Summary</TableHead>
                          <TableHead className="text-right">Qty</TableHead>
                          <TableHead>Burn Hours</TableHead>
                          <TableHead>kWh</TableHead>
                          <TableHead>Media</TableHead>
                          <TableHead className="text-right">Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {filtered.map((e) => {
                          const k = entryKwh(e);
                          return (
                            <TableRow key={e.id}>
                              <TableCell>
                                <button type="button" onClick={() => editEntry(e)} className="text-left hover:text-primary transition-colors min-h-11">
                                  <p className="font-medium">{e.generalLocation}</p>
                                  {e.specificLocation && <p className="text-sm text-muted-foreground">{e.specificLocation}</p>}
                                </button>
                              </TableCell>
                              <TableCell className="font-medium">{fixtureSummary(e) || <span className="text-muted-foreground">-</span>}</TableCell>
                              <TableCell className="text-right font-medium">{numText(e.quantity)}</TableCell>
                              <TableCell>
                                {e.burnHours ? (
                                  <div className="flex items-center gap-1 text-sm">
                                    <Clock className="h-3.5 w-3.5 text-muted-foreground" />
                                    {e.burnHours.toLocaleString("en-US")}h
                                  </div>
                                ) : (
                                  <span className="text-muted-foreground">-</span>
                                )}
                              </TableCell>
                              <TableCell>
                                {k ? (
                                  <div className="flex items-center gap-1 text-sm font-medium text-primary">
                                    <Zap className="h-3.5 w-3.5" />
                                    {formatKwh(k)}
                                  </div>
                                ) : (
                                  <span className="text-muted-foreground">-</span>
                                )}
                              </TableCell>
                              <TableCell>
                                <MediaButton e={e} />
                              </TableCell>
                              <TableCell>
                                <RowActions e={e} />
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>

                  {/* Narrow screens (Surface held upright): cards */}
                  <div className="lg:hidden space-y-3">
                    {filtered.map((e) => {
                      const k = entryKwh(e);
                      return (
                        <div key={e.id} className="rounded-lg border bg-card p-3 flex gap-3 items-start">
                          <button type="button" onClick={() => editEntry(e)} className="flex-1 min-w-0 text-left space-y-1">
                            <p className="font-medium">
                              {e.generalLocation}
                              {e.specificLocation && <span className="text-muted-foreground font-normal"> · {e.specificLocation}</span>}
                            </p>
                            <p className="text-sm">{fixtureSummary(e) || "-"}</p>
                            <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
                              <span>Qty {numText(e.quantity) || "-"}</span>
                              {e.burnHours ? <span>{e.burnHours.toLocaleString("en-US")}h</span> : null}
                              {k ? <span className="text-primary font-medium">{formatKwh(k)} kWh</span> : null}
                            </div>
                          </button>
                          <div className="flex items-center">
                            <MediaButton e={e} />
                            <RowActions e={e} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </>
          )}
        </CardContent>
      </Card>

      {filtered.length > 0 && (fixtureData.length > 0 || lampData.length > 0) && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          {[
            { title: "Fixtures by Type", desc: "Total fixture quantity by fixture type", data: fixtureData, colors: FIXTURE_COLORS, empty: "No fixture quantity data to display." },
            { title: "Lamps by Type", desc: "Total lamp count (quantity × lamps per fixture) by lamp type", data: lampData, colors: LAMP_COLORS, empty: "No lamp data to display." },
          ].map((c) => (
            <Card key={c.title}>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <PieChartIcon className="h-5 w-5" />
                  {c.title}
                </CardTitle>
                <CardDescription>
                  {c.desc}
                  {filtering ? " (filtered)" : ""}
                </CardDescription>
              </CardHeader>
              <CardContent>
                {c.data.length === 0 ? (
                  <p className="text-sm text-muted-foreground py-8 text-center">{c.empty}</p>
                ) : (
                  <div className="flex flex-col sm:flex-row items-center sm:items-start gap-6">
                    <div className="shrink-0">
                      <PieChart data={c.data} size={220} colors={c.colors} />
                    </div>
                    <div className="flex-1 w-full">
                      <PieLegend data={c.data} colors={c.colors} />
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Rename / default burn hours */}
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Audit details</DialogTitle>
            <DialogDescription>Change the site name or its default burn hours.</DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              saveDetails();
            }}
          >
            <div className="space-y-2">
              <Label htmlFor="editName">Site Name</Label>
              <Input id="editName" value={editName} onChange={(e) => setEditName(e.target.value)} autoFocus />
              {!editName.trim() && <p className="text-sm text-destructive">The audit needs a name.</p>}
            </div>
            <div className="space-y-2">
              <Label htmlFor="editHours">Default Burn Hours</Label>
              <Input id="editHours" type="number" inputMode="decimal" min="0" value={editHours} onChange={(e) => setEditHours(e.target.value)} />
              <p className="text-xs text-muted-foreground">Used for new entries only. Existing entries keep their hours.</p>
            </div>
            <DialogFooter className="gap-2">
              <Button type="button" variant="outline" onClick={() => setEditOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={!editName.trim()}>
                Save
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ExportDialog
        open={exportOpen}
        onOpenChange={setExportOpen}
        title={filtering ? "Export filtered entries" : "Export this audit"}
        description={
          filtering
            ? `The spreadsheet files include only the ${filtered.length} entries that match your filters. The audit package always includes everything.`
            : "Choose a format."
        }
        onError={setProblem}
        choices={[
          {
            id: "xlsx",
            icon: "excel",
            label: "Excel spreadsheet (.xlsx)",
            description: "Entries sheet plus a Summary sheet with both charts.",
            run: () => exportSiteXlsx(site, filtered, filters),
          },
          {
            id: "csv",
            icon: "csv",
            label: "CSV file",
            description: "Plain table that opens in any spreadsheet program.",
            run: () => exportSiteCsv(data.sites, site, filtered, filtering),
          },
          {
            id: "package",
            icon: "package",
            label: "Audit package (.zip)",
            description: "The whole audit with its photos, to share with a coworker or move to another data folder.",
            run: async () => {
              const missing = store ? await exportAuditPackage(data, site, store) : [];
              if (missing.length) toast({ message: `${missing.length} photo file(s) couldn't be found and were left out.` });
            },
          },
        ]}
      />

      {/* Delete audit */}
      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent>
          <DialogHeader>
            <div className="mx-auto p-3 bg-destructive/10 rounded-full w-fit mb-2">
              <AlertTriangle className="h-8 w-8 text-destructive" />
            </div>
            <DialogTitle className="text-center">Delete Entire Audit?</DialogTitle>
            <DialogDescription className="text-center">
              Are you sure you want to delete the audit for <strong>"{site.name}"</strong>? This will permanently delete the
              site, all {entries.length} lighting {entries.length === 1 ? "entry" : "entries"}, and their photos. (Today's
              backup in the backups folder still has it.)
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex-col sm:flex-row gap-2">
            <Button variant="outline" onClick={() => setDeleteOpen(false)} className="flex-1">
              Cancel
            </Button>
            <Button variant="destructive" onClick={removeSite} className="flex-1">
              <Trash2 className="h-4 w-4" /> Delete Audit
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {photoEntry && (
        <PhotoViewer
          photos={photoEntry.photos.map((p) => ({ key: p, path: p }))}
          title={[photoEntry.generalLocation, photoEntry.specificLocation, fixtureSummary(photoEntry)].filter(Boolean).join(" · ")}
          onClose={closeViewer}
        />
      )}
    </div>
  );
}
