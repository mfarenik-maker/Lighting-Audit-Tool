import type { ButtonHTMLAttributes, ReactNode } from "react";
import { CheckCircle2, AlertTriangle, XCircle, Circle } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Result } from "@/lib/results";

export function Button({
  variant = "primary",
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "danger" }) {
  return (
    <button
      {...props}
      className={cn(
        // min-h-11 = 44px, a comfortable finger-sized target.
        "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 text-sm font-medium transition-colors disabled:opacity-50 disabled:pointer-events-none",
        variant === "primary" && "bg-primary text-primary-foreground hover:opacity-90",
        variant === "secondary" && "bg-secondary text-foreground hover:bg-border",
        variant === "danger" && "bg-destructive text-white hover:opacity-90",
        className,
      )}
    />
  );
}

export function Card({ step, title, result, children }: { step: number; title: string; result?: Result; children: ReactNode }) {
  return (
    <section className="rounded-lg border border-border bg-card p-5 shadow-sm">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <h2 className="text-lg font-semibold">
          <span className="mr-2 inline-flex h-7 w-7 items-center justify-center rounded-full bg-primary text-sm text-primary-foreground">
            {step}
          </span>
          {title}
        </h2>
        <StatusPill result={result} />
      </div>
      <div className="space-y-3 text-sm">{children}</div>
    </section>
  );
}

export function StatusPill({ result }: { result?: Result }) {
  const status = result?.status ?? "untested";
  const map = {
    untested: { icon: Circle, text: "Not tested yet", cls: "text-muted-foreground bg-secondary" },
    pass: { icon: CheckCircle2, text: "Worked", cls: "text-white bg-success" },
    warn: { icon: AlertTriangle, text: "Partly worked", cls: "text-white bg-warning" },
    fail: { icon: XCircle, text: "Didn't work", cls: "text-white bg-destructive" },
  }[status];
  const Icon = map.icon;
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium", map.cls)}>
      <Icon className="h-4 w-4" />
      {map.text}
    </span>
  );
}

export function Detail({ result }: { result?: Result }) {
  if (!result) return null;
  return (
    <p className="rounded-md bg-secondary px-3 py-2 text-foreground">
      {result.detail} <span className="text-muted-foreground">({result.at})</span>
    </p>
  );
}
