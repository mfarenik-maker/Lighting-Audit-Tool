# Lumos: Lighting Audit Tool Rebuild Plan and Roadmap

_Last updated: 2026-12-14. Status: **Phase 5 built** (testing, in review). Phases 0–4 done; Phase 2 passed the on-Surface review. GPS/location feature dropped. Next: your real-world test, then Phase 6 (release)._

This file is the roadmap for rebuilding the lighting audit tool that was first made with Copilot App Builder (the old "LightAudit Pro" / "LumenLog" app). Every later piece of work should start by reading this file and should update it when plans change.

**App name: Lumos.** It replaces the old name "LumenLog".

---

## 1. The short version

- **What we're building:** the same lighting audit app you have today (same screens, same fields, same buttons, same math), but without SharePoint, plus a set of fixes and improvements you approved. Your audits are saved in a folder you choose.
- **How it runs:** as an **installable web app**. You open a link in Microsoft Edge once and click "Install." After that it has its own icon and window on your Surface Pro and keeps working with no internet connection.
- **Where it's hosted:** the app's code is published free with **GitHub Pages** from this (now public) repository. **Only the app's code is published. Your audit data never goes to GitHub.**
- **Where your data goes:** a **data folder** you pick. It can be a plain folder on the Surface (for example `Documents`) or a folder inside your **OneDrive** so it's synced and backed up. Both work the same way (section 5).
- **First step:** a tiny test version you try on your Surface (install, pick a folder, save, take a photo, work offline). That proves the approach on your actual tablet before we build everything.
- **Fallback:** if something on your Surface blocks the web-app approach, we switch to a regular Windows program. About 90% of the work carries over.
- **Who does what:** this plan was written on Opus 5.5 at high effort. Coding runs on Opus 5.5 at medium effort. Testing runs on Sonnet.

---

## 2. Requirements

1. **No SharePoint.** Data is stored in a folder the user chooses, either on the device or in a synced OneDrive folder.
2. **Runs on a Microsoft Surface Pro** (Windows, touch screen, on-screen keyboard, built-in camera). This Surface is **Wi-Fi only** (no cellular); on site it connects through a phone's mobile hotspot.
3. **Replicate the existing app**: same screens, fields, functions, and general look.
4. **Include the approved improvements** (section 6).
5. **One user.** Only one person enters audits.
6. **No import of old SharePoint audits** needed.
7. **Plain-language explanations** for a non-technical owner.
8. **Models:** plan on Opus 5.5 (high effort), coding on Opus 5.5 (medium effort), testing on Sonnet.

---

## 3. What the old app does (the checklist we must match)

Everything the old app does, screen by screen. The rebuild is "done" when every box here works in the new app (with the section 6 improvements layered on).

### Top bar (on every screen)
- [ ] App logo and name (now **Lumos**).
- [ ] Three tabs: **Dashboard**, **New Audit**, **Settings**. The current tab is highlighted. On narrow screens only the icons show.

### Dashboard (home screen)
- [ ] Title "Lighting Audit Dashboard."
- [ ] Summary tiles: Total Sites, Completed, In Progress, Total Fixtures, Total kWh.
- [ ] List of every audit site, showing: name, date created, number of entries, total kWh, and an "In Progress" (yellow) or "Complete" (green) badge. Tap a site to open it.
- [ ] **Export All** button: one spreadsheet of every entry from every site.
- [ ] **New Audit** button. Friendly "no audits yet" message when empty.

### New Audit screen
- [ ] Enter a site name, then "Continue to Add Fixtures," which creates the site (status "In Progress") and jumps straight to the entry form.

### Lighting entry form (add or edit one fixture group)
Sections and fields (* = required):
- [ ] **Location:** General Location*, Specific Location.
- [ ] **Fixture Details:** Fixture Type* (High Bay, Troffer, Recessed Can, Recessed Square, Industrial Strip, Surface Mounted Wrap, Vapor Tight, Track Head, Jelly Jar, Lamp Holder, Wall Pack, Canopy, Area Light, Flood), Fixture Size, Quantity*, Fixture Height (ft).
- [ ] **Smart Fixture Size list** that changes with the fixture type:
  - Industrial Strip / Vapor Tight / Surface Mounted Wrap → 2', 3', 4', 8'
  - Troffer → 1x4, 2x2, 2x4
  - Recessed Can / Recessed Square → 4", 6", 8", 10", 12"
  - Each list also has "Custom" (type your own). Other fixture types get a plain text box.
- [ ] **Lamp Details:** Lamp Count*, Lamp Type* (MH, HPS, T8, T12, T5, INC, CFL, LED, Other), Lamp Wattage*, Burn Hours (annual).
- [ ] **Installation Details:** Ceiling Type (Open, T-Grid, Hard, N/A), Mounting Type* (Recessed, Surface, Suspended, Wall, Tennon Slip Fitter, Yoke, Direct Arm), Controls.
- [ ] **Photo:** take or upload, preview, remove.
- ~~GPS coordinates, "Get Location" button, "View on Google Maps" link~~: **dropped** (decision 9).
- [ ] **Notes** box.
- [ ] **Copy from previous entry** card (new entries only): fills the form from the last entry in this site, except the photo.
- [ ] After saving a new entry, a pop-up asks: **Add Another Entry** (clears the form) or **Mark Audit Complete** (goes back to the dashboard).
- [ ] When editing: Cancel and Save Changes buttons.
- [ ] Save button stays grayed out until required fields are filled.

### Site detail screen
- [ ] Site name with a pencil button to rename it, status badge, created date, entry count.
- [ ] Buttons: **Export**, **Mark Complete / Reopen**, **Delete Audit** (with an "are you sure?" warning that says how many entries will be deleted), **Add Entry**.
- [ ] **Energy Usage** banner showing total kWh.
- [ ] **Search box** (searches location, fixture, lamp, mounting, ceiling, size, controls, notes).
- [ ] **Five filter dropdowns:** General Location, Fixture Type, Lamp Type, Mounting Type, Ceiling Type. Each only lists values that exist in this site. Shows "Showing X of Y," plus a Clear filters button.
- [ ] **Entries table:** Location, Fixture Summary, Qty, Burn Hours, kWh, Media (photo icon), Actions (edit / delete).
- [ ] **Fixture Summary** shorthand: size, lamp count + "L", wattage + "w", lamp type, fixture abbreviation. Example: `4' 2L 32w T8 IS`. Abbreviations: High Bay HB, Troffer PT, Recessed Can RC, Recessed Square RS, Industrial Strip IS, Surface Mounted Wrap SMW, Vapor Tight VT, Track Head TH, Jelly Jar JJ, Lamp Holder LH, Wall Pack WP, Canopy CPY, Area Light AR, Flood FL.
- [ ] **Two donut charts:** "Fixtures by Type" (counts fixture quantity) and "Lamps by Type" (counts quantity × lamps per fixture), each with a legend showing count and percent.
- [ ] Charts, kWh total, and export all follow the active filters ("Export Filtered").
- [ ] **Site export to Excel:** a title, summary line (created date, status, number of entries, total kWh), all 18 columns, then both charts with summary tables.
- [ ] Tap a photo icon to see the photo larger.

### Settings
- [ ] **Appearance:** three themes: Light, Dark, and "Cyberpunk" (neon). The choice is remembered.
- [ ] ~~Share app link~~ and ~~SharePoint data link~~: replaced by a **Data Folder** card (section 5).
- [ ] **About** card with version number.

### The one calculation
**kWh per year = Quantity × Lamp Count × Lamp Wattage × Burn Hours ÷ 1000.** If Burn Hours is blank, kWh shows as blank. (Decided: ballast factor is **not** added. The tool is for preliminary numbers.)

---

## 4. Chosen approach: installable web app

### What it is, in plain terms
The app is a web page that you "install" from Microsoft Edge. Once installed it has its own icon on the Start menu and taskbar, opens in its own window without the browser bar, and works with no internet. It uses a built-in Edge feature that lets an app read and write a folder **you** pick, and nothing else on your computer.

The old app's screens were written in a common, modern toolkit (React). We reuse most of those screen designs and replace only the "where does the data go" part. That keeps the look the same and saves a lot of work.

### Hosting
The repository is public, so the app is published free with **GitHub Pages** at an address like `https://mfarenik-maker.github.io/Lighting-Audit-Tool/`. Every time an approved change is merged, a robot (GitHub Actions) rebuilds and republishes the app automatically. The installed app picks up the new version the next time it opens with internet.

Because the repository is public, anyone could read the app's code. That's fine: it contains no audit data, passwords, or company links. We'll keep it that way (no real audit data, photos, or old SharePoint links ever go into the repository).

### Known risks (checked in Phase 0)
- **Folder permission:** Edge asks permission to edit your data folder. **Confirmed in Phase 0:** after closing and reopening the installed app, the folder was still allowed with no prompt.
- **Company device settings:** a managed Surface could have IT settings that block installing web apps or this folder feature. **Confirmed in Phase 0:** install and the folder feature both work. (Location services are turned off by the admin, which is one reason GPS was dropped.)

### Fallback: regular Windows program
If Phase 0 hits a blocker, the same screens get wrapped in a small Windows program (using a tool called Tauri) installed from a setup file. It has full file access with no prompts, but needs an installer for each update, and without a paid code-signing certificate Windows shows a "Windows protected your PC" warning. The file-saving part is built as a swappable piece so this switch is small.

---

## 5. How your data is stored

### The data folder
The first time you open the app, it asks you to **create a new data folder** or **open an existing one**. Inside it the app keeps:

```
Lighting Audit Data/
  lighting-audits.json     ← all sites and entries (the "data file")
  photos/                  ← full-quality JPG photos, named by entry
  backups/                 ← automatic dated copies of the data file (last 30 kept)
```

- **Why a folder instead of one file:** photos are big. Keeping them as separate picture files keeps the data file small and fast, keeps photos sharp, and lets you open them in any photo viewer. (The old app squeezed photos into blurry thumbnails so they'd fit inside SharePoint text fields.) Moving or copying your data is still simple: move or copy the one folder.
- **The data file** is plain text in a standard format (JSON). It isn't locked into this app.
- **Auto-save:** every change is saved right away, using a "write a new copy, then swap it in" method so a crash or dead battery mid-save can't corrupt the file.
- **Backups:** a dated copy goes into `backups/` each day you make changes, so a mistake can be rolled back.

### Local folder or OneDrive folder: both supported
You asked whether the data can live either on the device or in a synced OneDrive folder. **Yes, and it adds very little complexity.** OneDrive's synced folders show up in Windows as ordinary folders. The app just reads and writes files there, and the OneDrive program uploads the changes in the background. The app doesn't talk to OneDrive directly, so there's no sign-in or extra setup in the app.

What the app will do to make both work well:
- **Settings → Data Folder** shows which folder is in use, with buttons to **Open a different folder**, **Create a new folder**, and **Move my data to another folder** (copies the data file, photos, and backups, then switches to the new location). This is how you'd switch between a local folder and a OneDrive folder.
- **Recent folders list**, so switching back and forth is one tap.
- **"Changed elsewhere" check:** before saving, the app checks whether the data file was changed by something else since it was loaded (for example, OneDrive syncing a different version). If so, it stops and asks instead of overwriting.
- **Retry on busy file:** OneDrive sometimes holds a file for a moment while uploading. The app quietly retries the save a few times before showing an error.

Things to know about OneDrive (not app problems, just how OneDrive works):
- **Make the folder "Always keep on this device."** OneDrive can store files online only, to save space. If the data folder is online-only and you're offline on site, the app can't open it. Right-click the folder in File Explorer → **Always keep on this device**. The setup guide will show this with screenshots.
- **Mobile data use:** photos sync over your phone's hotspot when you're on site. Full-quality photos are roughly 0.5–1 MB each. If that matters, you can pause OneDrive syncing while on site and let it catch up back at the office.
- **One device at a time:** since you're the only user, this mostly won't come up. But if you ever open the same OneDrive data folder on two computers at once, OneDrive can make "conflict copies." The "changed elsewhere" check above protects against silently losing work.

---

## 6. Improvements (all approved)

### Group 1: Bug fixes and must-fix items
1. **Dates off by one day.** The old app stamped dates in UTC, so anything entered after about 4–5 PM Pacific got **tomorrow's** date. Fix: use the tablet's local date.
2. **"Total Fixtures" counted rows, not fixtures.** An entry with Quantity 40 counted as 1. Fix: show both "Entries" and "Fixtures" (sum of quantities).
3. **kWh math dropped decimals** (25.5 W became 25 W). Fix: keep decimals.
4. **"Take photo" on Windows likely opens a file browser,** not the camera (the trick the old app used works on phones but Windows ignores it; **confirmed in Phase 0**: it opened a file browser). Fix: a built-in camera screen with a big shutter button, plus "choose from files."
5. **Blurry photos missing from exports.** Fix: full-quality photo files; photo file names in exports.
6. **Site export wasn't a real Excel file** (a web page renamed to `.xls`, which makes Excel warn and may drop the charts). Fix: true `.xlsx` workbook.
7. **Deleting an audit could leave stray entries** if interrupted. Fix: a delete is a single save.
8. **Choice lists and the kWh formula were copied in several places** in the code. Fix: one shared copy (behind the scenes).
9. **No automated tests.** Fix: add them (Phase 6).
10. **Buttons too small for fingers** (about 32 px; ~44 px is recommended for touch). Fix: finger-sized buttons.
11. **SharePoint and Power Apps links in Settings** no longer apply. Fix: Data Folder card.

### Group 2: Improvements (all approved)
1. **Remember filters** when you go edit an entry and come back.
2. **Sort and search the dashboard site list** (newest first by default).
3. **Tablet-friendly entries list:** cards instead of a sideways-scrolling table when the Surface is held upright.
4. **Default burn hours per audit:** set once on the site; new entries pre-fill it.
5. ~~"Copy from previous entry" skips GPS~~: not needed, GPS dropped.
6. **Undo after delete:** a short "Entry deleted, Undo" message.
7. ~~Better location feedback~~: not needed, GPS dropped.
8. **More than one photo per entry** (for example, the fixture and its label).
9. **"Export All" as `.xlsx`** matching the site export, with site name, status, and date on every row. CSV stays as an extra option.
10. **Export/import a single audit** (one site packed with its photos) to share with a coworker or move between folders.

**GPS dropped (2026-12-14):** the Surface's location services are turned off by the company admin, and GPS wasn't very useful in practice, so the location feature is removed entirely.

### Group 3: Later ideas (not in this rebuild)
- ~~Fixture/ballast wattage~~: decided against. The tool gives preliminary numbers.
- Proposed LED retrofit fields and savings calculations.
- Report-ready PDF of a site audit with photos.
- Editing the choice lists (fixture types, lamp types, etc.) in Settings.

---

## 7. Roadmap

Each phase ends with something you can look at. ⭐ marks a check-in with you before moving on.

### Phase 0: Setup and "will it work on my Surface?" test (small)
- Project skeleton in this repository (same toolkit as the old app: React, TypeScript, Vite, Tailwind, shadcn/ui).
- GitHub Pages publishing set up, so there's a link.
- A **tiny test page** that: installs from Edge, creates/opens a data folder (try both a local folder and a OneDrive folder), saves and reloads a test record, opens the camera, and works with Wi-Fi off.
- ⭐ **You try it on your Surface** with a 5-minute checklist. If anything is blocked, we switch to the Windows-program fallback here.

**Phase 0 results (2026-12-14): passed. The web-app approach is confirmed; no need for the Windows-program fallback.**
- Installed from Edge as an app: worked.
- Saving to a folder on the Surface and to a OneDrive folder: both worked.
- Folder still allowed after closing and reopening: worked, no prompt.
- Built-in camera screen and saving the photo to `photos/`: worked, but it used the **front** camera. Fixed afterward to prefer the rear camera, with a "Switch camera" button.
- Old app's photo button: opened a file browser, not the camera (bug 4 confirmed).
- Opening with Wi-Fi off: worked.
- Location: timed out; location services are disabled by the admin. **Decision: drop GPS entirely.**
- Edge version 158; Surface screen reported as 976×1464 in portrait.

### Phase 1: Foundation (behind the scenes)
- Data model: Sites and Entries, real numbers instead of text, IDs that can't collide, a version number in the file for future upgrades.
- Storage layer: create/open folder, load, safe auto-save with retry, backups, "changed elsewhere" check, move-data, recent folders. Built as a swappable piece.
- Shared "rules" module: choice lists, fixture sizes, abbreviations, fixture summary, kWh formula.
- Automated tests for all of the above.

**Phase 1 status (2026-12-14): built.** Code lives in `src/domain/` (data model, rules, data changes) and `src/storage/` (folder access, data store, recent folders). 49 automated tests pass (`npm test`), and the folder code was also checked in a real Chromium browser. Not yet visible in the app: the screens come in Phase 2.

### Phase 2: Rebuild the screens (the big one)
- Layout, top bar, three themes (Light, Dark, Cyberpunk), new name and logo.
- Dashboard (with sort/search), New Audit (with default burn hours), Site Detail (search, remembered filters, table/cards, charts, rename, complete/reopen, delete with undo), Entry Form (all fields, smart size list, copy previous, add-another pop-up), Settings (themes, Data Folder, About).
- Reuse the old screen code where possible so it looks the same; Group 1 fixes applied.
- ⭐ **You review a working version** on your Surface.

**Phase 2 status (2026-12-14): built.** All five screens plus first-run folder setup, the "changed elsewhere" pop-up, and undo after delete. Photos were pulled forward from Phase 3: built-in camera (rear camera preferred), choose from files, several photos per entry, saved as full-quality files. Exports are **CSV for now** (Export, Export Filtered, Export All); the real `.xlsx` files with charts are Phase 4. Checked with an automated click-through in Chromium at 1368×912 and 912×1368 in all three themes.

### Phase 3: Photos
- ~~Built-in camera screen, "choose from files," multiple photos per entry, full-quality files~~: done early in Phase 2.
- Full-screen photo viewer: swipe, arrows or keyboard between photos, zoom to full size, opened from the site page's photo button and the entry form's thumbnails.

**Phase 3 status (2026-12-14): built.** Phase 2 review on the Surface: "working flawlessly, feels the same as the old app with improvements."

### Phase 4: Exports and sharing
- Site export as real `.xlsx`: entries sheet (all columns, photo file names), summary sheet with charts and breakdown tables, respects filters.
- Export All as `.xlsx` (plus CSV option).
- Export/import a single audit with its photos.

**Phase 4 status (2026-12-14): built.** The site page's Export button offers Excel (follows the current filters; Entries sheet plus a Summary sheet with breakdown tables and two pie-chart pictures), CSV, or an audit package (`.zip` holding the audit and its photos). The Dashboard has Export All (Excel or CSV) and Import Audit (reads an audit package; if that audit already exists it comes in as a copy named "(copy)"). Files go to the Downloads folder. Checked by reading the exported files back in automated tests and a Chromium click-through. Not yet checked: opening the files in real Excel on the Surface.

### Phase 5: Testing (run on Sonnet)
- Automated tests: math, summaries, filters, save/load, backups, "changed elsewhere," move-data, export contents.
- Automated click-through tests of every screen at Surface screen sizes, landscape and portrait, all three themes.
- Side-by-side check against the section 3 checklist.
- ⭐ **You do a real-world test**: one small audit on site.

**Phase 5 status (2026-12-14): automated testing done.** Unit tests went from 57 to 143 (kWh math, filters, loading damaged files, backups, "changed elsewhere," save retries, moving data, CSV and Excel contents, audit packages). A new click-through script (`npm run e2e`) walks every screen at 1368×912 and 912×1368 in all three themes, checks the kWh math on screen, reads the exported files back, and flags layout problems; it passes with no errors. Every section 3 item checked out as working (GPS dropped). Fixed: filters missed entries saved with stray spaces; a hand-damaged data file could crash instead of showing a friendly message; the dialog close (X) button and the top-bar logo were too small to tap easily. Still to do: your real-world test on site.

### Phase 6: Release
- Final version published; install steps with screenshots.
- One-page guide: setting up a local or OneDrive data folder, "Always keep on this device," backing up and moving data.

_(The earlier "import old SharePoint data" phase was dropped: not needed.)_

---

## 8. How the work is run

- **Planning:** Opus 5.5, high effort (this document).
- **Coding:** Opus 5.5, medium effort.
- **Testing:** Sonnet, for running and checking the automated and click-through tests.
- **Code changes** go to a working branch and a pull request (a proposed change you can review) on GitHub. Nothing is merged into `main` without your OK.
- **Knowledge gap:** a model and effort level can be requested for each piece of work, but which model actually served every step can't be independently verified. Anything that ran differently will be flagged.

---

## 9. Decisions

### Made
| # | Question | Decision |
|---|----------|----------|
| 1 | Approach | Installable web app; Windows program only as a fallback |
| 2 | Hosting | Repository made public; GitHub Pages |
| 3 | Storage | Data folder (data file + photos + backups); local or OneDrive folder both supported |
| 4 | Old SharePoint audits | Not imported |
| 5 | Users | Single user |
| 6 | Device | Surface Pro, Wi-Fi only, phone hotspot on site |
| 7 | Improvements | All of Group 1 and Group 2; no ballast factor |
| 8 | Name | **Lumos** |
| 9 | GPS / location | **Dropped** (admin has location services off; not useful in practice) |

### Still open
- None. (Note: "Lumos" is also used by other products and companies. That's fine for an internal tool; a trademark check would be worth doing only if the app is ever sold or shared outside the company.)

---

## Appendix: technical notes (for whoever writes the code)

- **Source of the old app:** project file `LightAudit Pro.zip` (not committed to this repo; it contains tenant-specific links). Key files: `src/pages/entry-form.tsx`, `site-detail.tsx`, `index.tsx`, `new-audit.tsx`, `settings.tsx`, `_layout.tsx`; `src/lib/audit-export.ts`; `src/components/pie-chart.tsx` (d3 donut); `src/contexts/ThemeContext.tsx`; `src/index.css` (theme colors incl. `.retro` Cyberpunk theme). Drop `@microsoft/power-apps`, `.power/`, `power.config.json`, `src/api/*` (generated SharePoint services), `fetch-all.ts`, and the dev-reload Vite plugins. Strip the share link and SharePoint URL from Settings.
- **Old data model** (SharePoint lists): `Sites { ID, siteId, siteName, status: In Progress|Complete, createdDate }`; `LightingEntries { ID, entryId, siteId, generalLocation, specificLocation, fixtureType, fixtureSize, lampCount, lampType, lampWattage, quantity, fixtureHeight, ceilingType, controls, mountingType, burnHours, photoUrl (base64 data URL), mapLocation ("lat,lng"), notes, createdDate }`. Numbers stored as strings; choice fields as `{ Value }`.
- **New data file:** `{ schemaVersion, sites: Site[], entries: Entry[] }` with UUIDs, numeric fields as numbers, choice fields as plain strings, `createdAt`/`updatedAt` as local timestamps, `site.defaultBurnHours`, `entry.photos: string[]` (relative file names under `photos/`). No GPS field.
- **Storage (web app):** File System Access API: `showDirectoryPicker({ mode: 'readwrite' })`, directory handles kept in IndexedDB (current + recent), `queryPermission`/`requestPermission` on launch behind a "Reconnect" button if needed. Atomic writes via `createWritable()`. Before each save compare the file's `lastModified` with the value at load; on mismatch, stop and prompt. Retry `NoModificationAllowedError`/`InvalidStateError` with backoff (OneDrive locks). Keep a `StorageAdapter` interface so a Tauri `fs` adapter can drop in; use an in-memory adapter for tests.
- **PWA:** web app manifest + service worker (e.g. `vite-plugin-pwa`), Vite `base` set to the Pages path, GitHub Actions workflow to build and deploy Pages from `main`. Use hash routing or a 404 fallback so deep links work on Pages.
- **Camera:** `getUserMedia({ video: { facingMode: 'environment' } })`, then pick the device whose label matches rear/back (Edge on Surface ignored `facingMode` and gave the front camera in Phase 0), with a switch-camera button; + canvas capture; `<input type=file accept=image/*>` fallback. JPEG ~0.85 quality, long side capped ~2000 px.
- **Excel export:** real `.xlsx` (e.g. ExcelJS); charts rendered to PNG from the d3 SVG and embedded as images (ExcelJS doesn't create native charts).
- **Single-audit package:** a `.zip` holding a JSON subset plus that site's photos (e.g. JSZip/fflate). Import assigns new IDs if they collide.
- **Tests:** Vitest (+ Testing Library) for logic and components; Playwright for end-to-end flows at Surface viewports (e.g. 1368×912 landscape, 912×1368 portrait).
- **Public repo hygiene:** never commit real audit data, photos, the old zip, or tenant URLs.
