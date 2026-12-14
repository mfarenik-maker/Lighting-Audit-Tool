/* eslint-disable react-refresh/only-export-components */
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";

interface ToastOptions {
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  /** Called when the toast goes away without the action being used. */
  onExpire?: () => void;
  durationMs?: number;
}

const ToastContext = createContext<(t: ToastOptions) => void>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<(ToastOptions & { id: number }) | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const current = useRef<typeof toast>(null);

  const finish = useCallback((used: boolean) => {
    const t = current.current;
    window.clearTimeout(timer.current);
    current.current = null;
    setToast(null);
    if (t && !used) t.onExpire?.();
  }, []);

  const show = useCallback(
    (t: ToastOptions) => {
      if (current.current) finish(false); // the previous one expires
      const next = { ...t, id: Date.now() };
      current.current = next;
      setToast(next);
      timer.current = window.setTimeout(() => finish(false), t.durationMs ?? 8000);
    },
    [finish],
  );

  useEffect(() => () => window.clearTimeout(timer.current), []);

  return (
    <ToastContext.Provider value={show}>
      {children}
      {toast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-2rem)] max-w-md" role="status">
          <div className="flex items-center gap-3 rounded-lg border bg-card text-card-foreground shadow-lg pl-4 pr-2 py-2">
            <span className="flex-1 text-sm">{toast.message}</span>
            {toast.actionLabel && (
              <Button
                variant="secondary"
                onClick={() => {
                  toast.onAction?.();
                  finish(true);
                }}
              >
                {toast.actionLabel}
              </Button>
            )}
            <Button variant="ghost" size="icon" aria-label="Dismiss" onClick={() => finish(false)}>
              <X className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);
