import { Link, Outlet, useLocation } from "react-router";
import { LayoutDashboard, Lightbulb, PlusCircle, Settings, WifiOff } from "lucide-react";
import { useEffect, useState } from "react";
import { useRegisterSW } from "virtual:pwa-register/react";
import { cn } from "@/lib/utils";
import { FolderGate } from "./FolderGate";
import { ProblemBanner, ConflictDialog } from "./SaveProblems";

const navItems = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard },
  { to: "/new-audit", label: "New Audit", icon: PlusCircle },
  { to: "/settings", label: "Settings", icon: Settings },
];

function useOnline() {
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);
  return online;
}

export default function Layout() {
  const location = useLocation();
  const online = useOnline();
  useRegisterSW(); // keeps the offline copy of the app up to date

  return (
    <div className="bg-background text-foreground flex flex-col min-h-svh">
      <header className="border-b sticky top-0 z-40 backdrop-blur supports-[backdrop-filter]:bg-background/80 bg-background/95">
        <div className="mx-auto w-full max-w-7xl px-4 md:px-8 h-16 flex items-center gap-4">
          <Link to="/" className="flex min-h-11 items-center gap-2 font-semibold tracking-tight text-base">
            <div className="bg-primary p-1.5 rounded-lg">
              <Lightbulb className="h-5 w-5 text-primary-foreground" />
            </div>
            <span className="hidden sm:inline">Lumos</span>
          </Link>
          {!online && (
            <span className="flex items-center gap-1 text-xs text-muted-foreground" title="No internet. Lumos still works.">
              <WifiOff className="h-4 w-4" /> Offline
            </span>
          )}
          <nav className="ml-auto flex items-center gap-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active =
                location.pathname === item.to || (item.to !== "/" && location.pathname.startsWith(item.to));
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  aria-label={item.label}
                  className={cn(
                    "flex items-center gap-2 px-3 rounded-lg text-sm font-medium transition-colors touch-target justify-center",
                    active
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground hover:bg-secondary",
                  )}
                >
                  <Icon className="h-5 w-5" />
                  <span className="hidden sm:inline">{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>
      </header>
      <main className="flex-1 w-full mx-auto max-w-7xl px-4 md:px-8 py-6">
        <ProblemBanner />
        <FolderGate>
          <Outlet />
        </FolderGate>
      </main>
      <ConflictDialog />
    </div>
  );
}
