import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { HashRouter, Route, Routes } from "react-router";
import "./index.css";
import { ThemeProvider } from "@/contexts/ThemeContext";
import { DataProvider } from "@/contexts/DataContext";
import { ToastProvider } from "@/components/Toast";
import Layout from "@/components/Layout";
import Dashboard from "@/pages/Dashboard";
import NewAudit from "@/pages/NewAudit";
import SiteDetail from "@/pages/SiteDetail";
import EntryForm from "@/pages/EntryForm";
import Settings from "@/pages/Settings";

// Hash-style links (…/#/site/123) work on GitHub Pages and offline without server setup.
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ThemeProvider>
      <DataProvider>
        <ToastProvider>
          <HashRouter>
            <Routes>
              <Route element={<Layout />}>
                <Route index element={<Dashboard />} />
                <Route path="new-audit" element={<NewAudit />} />
                <Route path="site/:siteId" element={<SiteDetail />} />
                <Route path="site/:siteId/entry" element={<EntryForm />} />
                <Route path="site/:siteId/entry/:entryId" element={<EntryForm />} />
                <Route path="settings" element={<Settings />} />
                <Route path="*" element={<Dashboard />} />
              </Route>
            </Routes>
          </HashRouter>
        </ToastProvider>
      </DataProvider>
    </ThemeProvider>
  </StrictMode>,
);
