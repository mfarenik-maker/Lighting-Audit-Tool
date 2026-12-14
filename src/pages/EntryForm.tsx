import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { AlertCircle, ArrowLeft, Camera, CheckCircle2, Copy, ImagePlus, Loader2, PlusCircle, Save, X } from "lucide-react";
import { useData } from "@/contexts/DataContext";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { NativeSelect } from "@/components/NativeSelect";
import { PhotoImg } from "@/components/PhotoThumb";
import { CameraDialog } from "@/components/CameraDialog";
import { PhotoViewer } from "@/components/PhotoViewer";
import { newId, type EntryFields, type Site } from "@/domain/model";
import { addEntry, copyFields, findSite, newEntryFields, previousEntry, setSiteStatus, updateEntry } from "@/domain/ops";
import {
  CEILING_TYPES,
  FIXTURE_TYPES,
  fixtureSizeOptions,
  isCustomSize,
  LAMP_TYPES,
  missingRequired,
  MOUNTING_TYPES,
} from "@/domain/rules";
import { numText, parseNum } from "@/lib/format";
import { fileToJpeg } from "@/lib/photos";

const CUSTOM = "__custom__";
const NUMBER_FIELDS = ["quantity", "fixtureHeight", "lampCount", "lampWattage", "burnHours"] as const;
type NumberField = (typeof NUMBER_FIELDS)[number];
type TextField = Exclude<keyof EntryFields, NumberField | "photos">;
type FormState = Record<TextField | NumberField, string>;

interface PhotoItem {
  key: string;
  path?: string; // already in the data folder
  blob?: Blob; // new, saved when the entry is saved
}

function toForm(f: EntryFields): FormState {
  const out = {} as FormState;
  for (const [k, v] of Object.entries(f)) {
    if (k === "photos") continue;
    out[k as keyof FormState] = (NUMBER_FIELDS as readonly string[]).includes(k) ? numText(v as number | null) : String(v ?? "");
  }
  return out;
}

function fromForm(form: FormState, photos: string[]): EntryFields {
  const f = { ...form, photos } as unknown as EntryFields;
  for (const k of NUMBER_FIELDS) (f as unknown as Record<string, number | null>)[k] = parseNum(form[k]);
  for (const [k, v] of Object.entries(form)) {
    if (!(NUMBER_FIELDS as readonly string[]).includes(k)) (f as unknown as Record<string, string>)[k] = v.trim();
  }
  return f;
}

const photoItems = (paths: string[]): PhotoItem[] => paths.map((p) => ({ key: p, path: p }));

export default function EntryForm() {
  const { siteId = "", entryId } = useParams();
  const navigate = useNavigate();
  const { data, update, store } = useData();
  const site = findSite(data, siteId);
  const existing = entryId ? data.entries.find((e) => e.id === entryId) : undefined;
  const isEdit = !!entryId;
  const prev = !isEdit ? previousEntry(data, siteId) : undefined;

  const [form, setForm] = useState<FormState>(() =>
    toForm(existing ?? (site ? newEntryFields(site) : newEntryFields({ defaultBurnHours: null } as Site))),
  );
  const [customSize, setCustomSize] = useState(() => (existing ? isCustomSize(existing.fixtureType, existing.fixtureSize) : false));
  const [photos, setPhotos] = useState<PhotoItem[]>(() => photoItems(existing?.photos ?? []));
  const [cameraOpen, setCameraOpen] = useState(false);
  const [viewIndex, setViewIndex] = useState<number | null>(null);
  const closeViewer = useCallback(() => setViewIndex(null), []);
  const [processing, setProcessing] = useState(false);
  const [photoError, setPhotoError] = useState("");
  const [saving, setSaving] = useState(false);
  const [savedOpen, setSavedOpen] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const topRef = useRef<HTMLDivElement>(null);

  // If the person goes from editing one entry straight to another, load the new one.
  useEffect(() => {
    if (existing) {
      setForm(toForm(existing));
      setCustomSize(isCustomSize(existing.fixtureType, existing.fixtureSize));
      setPhotos(photoItems(existing.photos));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entryId]);

  const fields = useMemo(() => fromForm(form, []), [form]);
  const missing = missingRequired(fields);
  const sizeOptions = fixtureSizeOptions(form.fixtureType);

  if (!site) {
    return (
      <div className="text-center py-12">
        <p className="text-muted-foreground">This audit wasn't found.</p>
        <Button asChild className="mt-4">
          <Link to="/">Back to Dashboard</Link>
        </Button>
      </div>
    );
  }
  if (isEdit && !existing) {
    return (
      <div className="text-center py-12">
        <p className="text-muted-foreground">Entry not found</p>
        <Button asChild className="mt-4">
          <Link to={`/site/${siteId}`}>Back to Site</Link>
        </Button>
      </div>
    );
  }

  const set = (k: keyof FormState, v: string) => setForm((f) => ({ ...f, [k]: v }));

  function copyPrevious() {
    if (!prev) return;
    setForm(toForm(copyFields(prev)));
    setCustomSize(isCustomSize(prev.fixtureType, prev.fixtureSize));
  }

  async function addFiles(files: FileList | null) {
    if (!files?.length) return;
    setPhotoError("");
    setProcessing(true);
    try {
      const blobs = await Promise.all([...files].map(fileToJpeg));
      setPhotos((p) => [...p, ...blobs.map((blob) => ({ key: newId(), blob }))]);
    } catch {
      setPhotoError("One of those pictures couldn't be read. Try a different photo.");
    } finally {
      setProcessing(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (missing.length || saving || !store) return;
    setSaving(true);
    const id = existing?.id ?? newId();
    try {
      const paths: string[] = [];
      for (const p of photos) paths.push(p.path ?? (await store.savePhoto(p.blob!, id)));
      const entryFields = fromForm(form, paths);
      const ok = await update((d) => (existing ? updateEntry(d, id, entryFields) : addEntry(d, siteId, entryFields, id).data));
      if (!ok) return;
      if (existing) {
        const removed = existing.photos.filter((p) => !paths.includes(p));
        await store.deletePhotos(removed).catch(() => {});
        navigate(`/site/${siteId}`);
      } else {
        resetForm();
        setSavedOpen(true);
      }
    } catch {
      setPhotoError("A photo couldn't be saved to your data folder, so the entry wasn't saved. Try again.");
    } finally {
      setSaving(false);
    }
  }

  function resetForm() {
    setForm(toForm(newEntryFields(site!)));
    setCustomSize(false);
    setPhotos([]);
    setPhotoError("");
  }

  async function markComplete() {
    const ok = await update((d) => setSiteStatus(d, siteId, "Complete"));
    if (ok) navigate("/");
  }

  const numberInput = (key: NumberField, label: string, placeholder: string, required = false) => (
    <div className="space-y-2">
      <Label htmlFor={key}>
        {label}
        {required && " *"}
      </Label>
      <Input
        id={key}
        type="number"
        inputMode="decimal"
        min="0"
        step="any"
        placeholder={placeholder}
        value={form[key]}
        onChange={(e) => set(key, e.target.value)}
      />
    </div>
  );

  return (
    <div className="max-w-2xl mx-auto space-y-6" ref={topRef}>
      <div>
        <Link
          to={`/site/${siteId}`}
          className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground w-fit mb-2 touch-target"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to {site.name}
        </Link>
        <h1 className="text-2xl font-bold tracking-tight">{isEdit ? "Edit Lighting Entry" : "Add Lighting Entry"}</h1>
        <p className="text-muted-foreground mt-1">
          {isEdit ? `Update fixture details for ${site.name}` : `Enter fixture details for ${site.name}`}
        </p>
      </div>

      {prev && (
        <Card className="border-primary/30 bg-primary/5 py-4">
          <CardContent>
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="p-2 bg-primary/10 rounded-md shrink-0">
                  <Copy className="h-4 w-4 text-primary" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-medium">Copy details from previous entry</p>
                  <p className="text-xs text-muted-foreground truncate">
                    {prev.generalLocation}
                    {prev.fixtureType ? ` · ${prev.fixtureType}` : ""} (photos aren't copied)
                  </p>
                </div>
              </div>
              <Button type="button" variant="secondary" onClick={copyPrevious} className="shrink-0">
                <Copy className="h-4 w-4" />
                Copy
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <form onSubmit={save} className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Location</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="generalLocation">General Location *</Label>
              <Input
                id="generalLocation"
                placeholder="e.g., Main Production Floor, Warehouse A"
                value={form.generalLocation}
                onChange={(e) => set("generalLocation", e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="specificLocation">Specific Location</Label>
              <Input
                id="specificLocation"
                placeholder="e.g., Assembly Line B, Aisle 5"
                value={form.specificLocation}
                onChange={(e) => set("specificLocation", e.target.value)}
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Fixture Details</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="fixtureType">Fixture Type *</Label>
                <NativeSelect
                  id="fixtureType"
                  value={form.fixtureType}
                  options={FIXTURE_TYPES}
                  onChange={(e) => {
                    setForm((f) => ({ ...f, fixtureType: e.target.value, fixtureSize: "" }));
                    setCustomSize(false);
                  }}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="fixtureSize">Fixture Size</Label>
                {sizeOptions.length > 0 ? (
                  <div className="space-y-2">
                    <NativeSelect
                      id="fixtureSize"
                      placeholder="Select size..."
                      value={customSize ? CUSTOM : sizeOptions.includes(form.fixtureSize) ? form.fixtureSize : ""}
                      options={sizeOptions}
                      onChange={(e) => {
                        const v = e.target.value;
                        setCustomSize(v === CUSTOM);
                        set("fixtureSize", v === CUSTOM ? "" : v);
                      }}
                    >
                      <option value={CUSTOM}>Custom</option>
                    </NativeSelect>
                    {customSize && (
                      <Input
                        id="fixtureSizeCustom"
                        aria-label="Custom fixture size"
                        placeholder="Enter custom size"
                        value={form.fixtureSize}
                        onChange={(e) => set("fixtureSize", e.target.value)}
                        autoFocus
                      />
                    )}
                  </div>
                ) : (
                  <Input
                    id="fixtureSize"
                    placeholder={form.fixtureType ? "Optional" : "Select a fixture type first"}
                    value={form.fixtureSize}
                    onChange={(e) => set("fixtureSize", e.target.value)}
                  />
                )}
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {numberInput("quantity", "Quantity", "Number of fixtures", true)}
              {numberInput("fixtureHeight", "Fixture Height (ft)", "Height in feet")}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Lamp Details</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {numberInput("lampCount", "Lamp Count", "Lamps per fixture", true)}
              <div className="space-y-2">
                <Label htmlFor="lampType">Lamp Type *</Label>
                <NativeSelect id="lampType" value={form.lampType} options={LAMP_TYPES} onChange={(e) => set("lampType", e.target.value)} />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {numberInput("lampWattage", "Lamp Wattage", "Watts", true)}
              {numberInput("burnHours", "Burn Hours", "Annual hours of operation")}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Installation Details</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="ceilingType">Ceiling Type</Label>
                <NativeSelect id="ceilingType" value={form.ceilingType} options={CEILING_TYPES} onChange={(e) => set("ceilingType", e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="mountingType">Mounting Type *</Label>
                <NativeSelect id="mountingType" value={form.mountingType} options={MOUNTING_TYPES} onChange={(e) => set("mountingType", e.target.value)} />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="controls">Controls</Label>
              <Input
                id="controls"
                placeholder="e.g., Manual switch, Dimmer, Occupancy sensor"
                value={form.controls}
                onChange={(e) => set("controls", e.target.value)}
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Photos</CardTitle>
            <CardDescription>Take as many as you need (for example, the fixture and its label)</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {photos.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {photos.map((p) => (
                  <div key={p.key} className="relative">
                    <button type="button" className="block w-full" aria-label="View photo" onClick={() => setViewIndex(photos.indexOf(p))}>
                      <PhotoImg path={p.path} blob={p.blob} className="w-full h-36 object-cover rounded-lg border" />
                    </button>
                    <Button
                      type="button"
                      variant="destructive"
                      size="icon"
                      className="absolute top-1 right-1"
                      aria-label="Remove photo"
                      onClick={() => setPhotos((list) => list.filter((x) => x.key !== p.key))}
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
            {processing && (
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" /> Processing photo…
              </p>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Button type="button" variant="outline" className="h-20 border-dashed" onClick={() => setCameraOpen(true)}>
                <Camera className="h-6 w-6" /> Take photo
              </Button>
              <Button type="button" variant="outline" className="h-20 border-dashed" onClick={() => fileInput.current?.click()}>
                <ImagePlus className="h-6 w-6" /> Choose from files
              </Button>
            </div>
            <input ref={fileInput} type="file" accept="image/*" multiple className="hidden" onChange={(e) => addFiles(e.target.files)} />
            {photoError && (
              <div className="flex items-start gap-2 text-sm text-destructive bg-destructive/10 border border-destructive/20 rounded-md p-2">
                <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
                <span>{photoError}</span>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Notes</CardTitle>
          </CardHeader>
          <CardContent>
            <Textarea
              id="notes"
              aria-label="Notes"
              placeholder="Additional observations, recommendations, or comments..."
              value={form.notes}
              onChange={(e) => set("notes", e.target.value)}
              className="min-h-[100px]"
            />
          </CardContent>
        </Card>

        {missing.length > 0 && (
          <p className="text-sm text-muted-foreground">Still needed: {missing.join(", ")}.</p>
        )}

        {isEdit ? (
          <div className="flex flex-col sm:flex-row gap-3">
            <Button type="button" variant="outline" size="lg" className="flex-1" onClick={() => navigate(`/site/${siteId}`)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" size="lg" className="flex-1" disabled={missing.length > 0 || saving || processing}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              {saving ? "Saving Changes..." : "Save Changes"}
            </Button>
          </div>
        ) : (
          <Button type="submit" size="lg" className="w-full" disabled={missing.length > 0 || saving || processing}>
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            {saving ? "Saving Entry..." : "Save Entry"}
          </Button>
        )}
      </form>

      {viewIndex != null && <PhotoViewer photos={photos} startIndex={viewIndex} title="Photos for this entry" onClose={closeViewer} />}

      <CameraDialog
        open={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onPhoto={(blob) => setPhotos((p) => [...p, { key: newId(), blob }])}
      />

      <Dialog
        open={savedOpen}
        onOpenChange={(o) => {
          setSavedOpen(o);
          if (!o) topRef.current?.scrollIntoView();
        }}
      >
        <DialogContent>
          <DialogHeader>
            <div className="mx-auto p-3 bg-success/10 rounded-full w-fit mb-2">
              <CheckCircle2 className="h-8 w-8 text-success" />
            </div>
            <DialogTitle className="text-center">Entry Saved!</DialogTitle>
            <DialogDescription className="text-center">
              The lighting entry has been saved. What would you like to do next?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex-col sm:flex-row gap-2">
            <Button
              variant="outline"
              className="flex-1"
              onClick={() => {
                setSavedOpen(false);
                window.scrollTo({ top: 0 });
              }}
            >
              <PlusCircle className="h-4 w-4" />
              Add Another Entry
            </Button>
            <Button className="flex-1" onClick={markComplete}>
              <CheckCircle2 className="h-4 w-4" /> Mark Audit Complete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
