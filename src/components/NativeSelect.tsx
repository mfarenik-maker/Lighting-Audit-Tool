import { ChevronDown } from "lucide-react";
import type { SelectHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

/** The plain dropdown style used across the old app (works well with touch). */
export function NativeSelect({
  options,
  placeholder = "Select type...",
  className,
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & { options?: readonly string[]; placeholder?: string }) {
  return (
    <div className="relative">
      <select
        {...props}
        className={cn(
          "flex h-11 w-full rounded-md border border-input bg-background px-3 py-2 pr-9 text-base shadow-xs appearance-none focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:border-ring md:text-sm",
          className,
        )}
      >
        <option value="">{placeholder}</option>
        {options?.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
        {children}
      </select>
      <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
    </div>
  );
}
