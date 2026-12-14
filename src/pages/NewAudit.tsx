import { useState } from "react";
import { useNavigate } from "react-router";
import { ArrowRight, Building2, Loader2 } from "lucide-react";
import { useData } from "@/contexts/DataContext";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { addSite } from "@/domain/ops";
import { parseNum } from "@/lib/format";

export default function NewAudit() {
  const { update } = useData();
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [burnHours, setBurnHours] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || busy) return;
    setBusy(true);
    let id = "";
    const ok = await update((d) => {
      const r = addSite(d, name, parseNum(burnHours));
      id = r.site.id;
      return r.data;
    });
    setBusy(false);
    if (ok) navigate(`/site/${id}/entry`);
  }

  return (
    <div className="max-w-lg mx-auto">
      <Card>
        <CardHeader className="text-center">
          <div className="mx-auto p-3 bg-primary/10 rounded-full w-fit mb-2">
            <Building2 className="h-8 w-8 text-primary" />
          </div>
          <CardTitle className="text-xl">Start New Audit</CardTitle>
          <CardDescription>Enter the site name to begin your lighting audit</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={submit} className="space-y-6">
            <div className="space-y-2">
              <Label htmlFor="siteName">Site Name</Label>
              <Input
                id="siteName"
                placeholder="e.g., Main Street Warehouse"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="h-12 text-base"
                autoFocus
                required
              />
              <p className="text-xs text-muted-foreground">This name will identify the site in your dashboard</p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="defaultBurnHours">Default Burn Hours (optional)</Label>
              <Input
                id="defaultBurnHours"
                type="number"
                inputMode="decimal"
                min="0"
                placeholder="e.g., 4000"
                value={burnHours}
                onChange={(e) => setBurnHours(e.target.value)}
                className="h-12 text-base"
              />
              <p className="text-xs text-muted-foreground">
                Pre-fills Burn Hours on each new entry for this site. You can still change it per entry.
              </p>
            </div>
            <Button type="submit" size="lg" className="w-full" disabled={!name.trim() || busy}>
              {busy ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> Creating...
                </>
              ) : (
                <>
                  Continue to Add Fixtures <ArrowRight className="h-4 w-4" />
                </>
              )}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
