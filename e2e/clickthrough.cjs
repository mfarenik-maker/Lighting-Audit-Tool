#!/usr/bin/env node
/*
 * Lumos click-through test. Walks every screen at two Surface sizes in three
 * themes. Fails on console/page errors, wrong kWh numbers and layout problems.
 *
 *   node e2e/clickthrough.cjs [--serve] [--only=1368x912:dark] [--shots=DIR]
 *
 * Needs the app running at BASE_URL (default http://localhost:4173/Lighting-Audit-Tool/),
 * e.g. `npm run build && npx vite preview --port 4173`. --serve starts that preview itself.
 * See e2e/README.md.
 */
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const os = require('os');
const http = require('http');
const { spawn } = require('child_process');

const ROOT = path.join(__dirname, '..');
const ExcelJS = require(path.join(ROOT, 'node_modules', 'exceljs'));
const BASE = process.env.BASE_URL || 'http://localhost:4173/Lighting-Audit-Tool/';
const args = process.argv.slice(2);
const argVal = (n) => (args.find((a) => a.startsWith(`--${n}=`)) || '').split('=')[1];
const SHOTS = argVal('shots') || '/tmp/claude-0/e2e-shots';
const ONLY = argVal('only'); // e.g. 1368x912:dark
const SIZES = [
  { w: 1368, h: 912, name: '1368x912' },
  { w: 912, h: 1368, name: '912x1368' },
];
const THEMES = [
  { key: 'light', label: 'Light' },
  { key: 'dark', label: 'Dark' },
  { key: 'retro', label: 'Cyberpunk' }, // stored as "retro" in localStorage key lumos-theme
];
// 1x1 PNG, used for "choose from files"
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

const failures = []; // {combo, step, msg}
const layoutIssues = new Map(); // key -> {kind, desc, screen, combos:Set}
const log = (...a) => console.log(...a);

function reachable(url) {
  return new Promise((res) => {
    const r = http.get(url, (resp) => { resp.resume(); res(resp.statusCode < 500); });
    r.on('error', () => res(false));
    r.setTimeout(3000, () => { r.destroy(); res(false); });
  });
}

/** Runs inside the page: returns layout problems on the current screen. */
function scanLayout() {
  const out = [];
  const desc = (el) => {
    const t = (el.getAttribute('aria-label') || el.innerText || el.getAttribute('placeholder') || el.id || '').trim().replace(/\s+/g, ' ').slice(0, 40);
    return `<${el.tagName.toLowerCase()}> "${t}"`;
  };
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return false;
    const cs = getComputedStyle(el);
    return cs.visibility !== 'hidden' && cs.display !== 'none' && parseFloat(cs.opacity) > 0;
  };
  const clippedByAncestor = (el) => {
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      const o = getComputedStyle(p).overflowX;
      if (o === 'auto' || o === 'scroll' || o === 'hidden') return true;
    }
    return false;
  };
  const vw = window.innerWidth;
  if (document.documentElement.scrollWidth > vw + 1) {
    out.push({ kind: 'horizontal-scroll', desc: `page is ${document.documentElement.scrollWidth}px wide in a ${vw}px window` });
  }
  const interactive = 'a[href], button, select, input:not([type=hidden]):not([type=file]), textarea, [role=button], [role=tab]';
  for (const el of document.querySelectorAll(interactive)) {
    if (!visible(el) || el.closest('[aria-hidden=true]')) continue;
    const r = el.getBoundingClientRect();
    if (r.height < 40 || r.width < 40) out.push({ kind: 'small-touch-target', desc: `${desc(el)} is ${Math.round(r.width)}x${Math.round(r.height)}px` });
  }
  for (const el of document.querySelectorAll('body *')) {
    if (el.closest('svg') && el.tagName.toLowerCase() !== 'svg') continue;
    if (!visible(el) || el.closest('.sr-only')) continue;
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    if ((r.right > vw + 1 || r.left < -1) && cs.position !== 'fixed' && !clippedByAncestor(el)) {
      out.push({ kind: 'off-screen', desc: `${desc(el)} spans ${Math.round(r.left)}..${Math.round(r.right)} (window ${vw})` });
      continue;
    }
    const isCtl = /^(button|a|select|input|label)$/i.test(el.tagName);
    const ox = cs.overflowX;
    if (el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0) {
      const clipping = ox === 'hidden' || ox === 'clip';
      const ellipsis = cs.textOverflow === 'ellipsis';
      if (clipping && !ellipsis && (isCtl || el.children.length === 0)) {
        out.push({ kind: 'clipped-text', desc: `${desc(el)} content ${el.scrollWidth}px in ${el.clientWidth}px box` });
      }
    }
    if (isCtl && el.scrollHeight > el.clientHeight + 2 && cs.overflowY !== 'visible' && el.tagName !== 'SELECT' && el.tagName !== 'INPUT') {
      out.push({ kind: 'clipped-text', desc: `${desc(el)} content ${el.scrollHeight}px tall in ${el.clientHeight}px box` });
    }
  }
  return out;
}

async function runCombo(browser, size, theme) {
  const combo = `${size.name}:${theme.key}`;
  const dir = path.join(SHOTS, `${size.name}-${theme.key}`);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lumos-e2e-'));
  const ctx = await browser.newContext({ viewport: { width: size.w, height: size.h }, permissions: ['camera'], acceptDownloads: true, hasTouch: true });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(`pageerror: ${e}`));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(`console.error: ${m.text()}`); });
  // Folder picker stub -> OPFS. Theme seeded once per browser session so Settings clicks stick.
  await page.addInitScript((t) => {
    window.showDirectoryPicker = async () => {
      const root = await navigator.storage.getDirectory();
      return root.getDirectoryHandle(localStorage.getItem('pickName') || 'Lumos Data', { create: true });
    };
    if (!sessionStorage.getItem('__seeded')) { localStorage.setItem('lumos-theme', t); sessionStorage.setItem('__seeded', '1'); }
  }, theme.key);

  let n = 0;
  let screen = 'start';
  const shot = async (name) => { n++; await page.screenshot({ path: path.join(dir, `${String(n).padStart(2, '0')}-${name}.png`), fullPage: true }).catch(() => {}); };
  const fail = (msg) => { failures.push({ combo, step: screen, msg }); log(`  FAIL [${screen}] ${msg}`); };
  const check = (cond, msg) => { if (!cond) fail(msg); return !!cond; };
  const eq = (actual, expected, what) => check(actual === expected, `${what}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  const has = (text, sub, what) => check(String(text).includes(sub), `${what}: expected to contain ${JSON.stringify(sub)}, got ${JSON.stringify(String(text).slice(0, 160))}`);
  const settle = (ms = 350) => page.waitForTimeout(ms);
  const layout = async (name) => {
    screen = name;
    const found = await page.evaluate(scanLayout);
    for (const f of found) {
      const key = `${f.kind}|${f.desc.replace(/\d+(\.\d+)?/g, '#')}`;
      if (!layoutIssues.has(key)) layoutIssues.set(key, { ...f, screens: new Set(), combos: new Set(), example: f.desc });
      layoutIssues.get(key).screens.add(name);
      layoutIssues.get(key).combos.add(combo);
    }
    await shot(name);
  };
  const text = (loc) => loc.innerText();
  const root = page.locator('main');
  const download = async (clickFn, file) => {
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }), clickFn()]);
    const p = path.join(tmp, file);
    await dl.saveAs(p);
    await page.getByRole('dialog').waitFor({ state: 'detached', timeout: 10000 }).catch(() => {});
    return { name: dl.suggestedFilename(), p };
  };
  async function entryBasics(loc, type, qty, lampCount, lampType, watts, mounting) {
    await page.locator('#generalLocation').fill(loc);
    await page.locator('#fixtureType').selectOption(type);
    await page.locator('#quantity').fill(qty);
    await page.locator('#lampCount').fill(lampCount);
    await page.locator('#lampType').selectOption(lampType);
    await page.locator('#lampWattage').fill(watts);
    await page.locator('#mountingType').selectOption(mounting);
  }

  log(`\n=== ${combo} (${theme.label}) ===`);
  try {
    // ---- first-run folder setup
    screen = 'first-run';
    await page.goto(BASE); await settle(900);
    const cls = await page.evaluate(() => document.documentElement.className);
    check(theme.key === 'light' ? !/dark|retro/.test(cls) : cls.includes(theme.key), `html class "${cls}" doesn't match theme ${theme.key}`);
    has(await text(root), 'Welcome to Lumos', 'welcome text');
    await layout('first-run');
    await page.getByRole('button', { name: 'Create a new data folder' }).click(); await settle(600);
    has(await text(root), 'No audit sites yet', 'empty dashboard message');
    await layout('dashboard-empty');
    check(await page.getByRole('button', { name: /Export All/ }).isDisabled(), 'Export All should be disabled with no entries');

    // ---- top bar
    screen = 'top-bar';
    for (const t of ['Dashboard', 'New Audit', 'Settings']) check(await page.getByRole('link', { name: t, exact: true }).count() > 0, `nav tab ${t} missing`);
    check(await page.getByRole('link', { name: 'Dashboard', exact: true }).evaluate((e) => e.className.includes('bg-primary')), 'current tab not highlighted');

    // ---- new audit (blank name keeps button disabled)
    await page.getByRole('link', { name: 'New Audit', exact: true }).first().click(); await settle();
    check(await page.getByRole('button', { name: /Continue to Add Fixtures/ }).isDisabled(), 'Continue should be disabled with empty name');
    await layout('new-audit');
    await page.locator('#siteName').fill('Test Warehouse');
    await page.locator('#defaultBurnHours').fill('4000');
    await page.getByRole('button', { name: /Continue to Add Fixtures/ }).click(); await settle(600);

    // ---- entry form 1: camera photo, smart size
    screen = 'entry-form';
    check(/entry$/.test(page.url()), `expected entry form url, got ${page.url()}`);
    eq(await page.locator('#burnHours').inputValue(), '4000', 'burn hours prefilled from site default');
    check(await page.getByRole('button', { name: 'Save Entry' }).isDisabled(), 'Save Entry should start disabled');
    eq(await page.getByRole('button', { name: /Copy$/ }).count(), 0, 'copy-previous card on first entry');
    await layout('entry-form-empty');
    await entryBasics('Warehouse', 'Industrial Strip', '40', '2', 'T8', '32', 'Suspended');
    await page.locator('#specificLocation').fill('Aisle 5');
    await page.locator('#fixtureHeight').fill('14');
    await page.locator('#ceilingType').selectOption('Open');
    await page.locator('#controls').fill('Manual switch');
    await page.locator('#notes').fill('First note');
    eq((await page.locator('#fixtureSize option').allTextContents()).join('|'), "Select size...|2'|3'|4'|8'|Custom", 'Industrial Strip size list');
    await page.locator('#fixtureSize').selectOption("4'");
    check(await page.getByRole('button', { name: 'Save Entry' }).isEnabled(), 'Save Entry should enable once required fields are filled');
    // Missing-field hint comes back when a required field is cleared
    await page.locator('#lampWattage').fill('');
    has(await text(root), 'Still needed', 'missing-fields hint');
    check(await page.getByRole('button', { name: 'Save Entry' }).isDisabled(), 'Save Entry should disable when wattage cleared');
    await page.locator('#lampWattage').fill('32');
    await page.getByRole('button', { name: 'Take photo' }).first().click(); await settle(1500);
    await layout('camera-dialog');
    await page.getByRole('dialog', { name: 'Camera' }).getByRole('button', { name: 'Take photo', exact: true }).click(); await settle(600);
    await page.getByRole('button', { name: /Done/ }).click(); await settle();
    screen = 'entry-form';
    eq(await page.getByRole('button', { name: 'View photo' }).count(), 1, 'photo thumbnails after camera shot');
    await layout('entry-form-filled');
    await page.getByRole('button', { name: 'Save Entry' }).click(); await settle(900);
    has(await text(page.getByRole('dialog')), 'Entry Saved!', 'saved dialog');
    await layout('saved-dialog');
    await page.getByRole('button', { name: 'Add Another Entry' }).click(); await settle();
    eq(await page.locator('#generalLocation').inputValue(), '', 'form cleared after Add Another');
    eq(await page.locator('#burnHours').inputValue(), '4000', 'burn hours re-prefilled after Add Another');

    // ---- entry 2: copy previous, custom size, file photo
    screen = 'entry-form-2';
    await layout('entry-form-copy-card');
    await page.getByRole('button', { name: 'Copy', exact: true }).click(); await settle();
    eq(await page.locator('#generalLocation').inputValue(), 'Warehouse', 'copied general location');
    eq(await page.locator('#fixtureSize').inputValue(), "4'", 'copied size');
    eq(await page.locator('#lampWattage').inputValue(), '32', 'copied wattage');
    eq(await page.getByRole('button', { name: 'View photo' }).count(), 0, 'photos are not copied');
    await page.locator('#generalLocation').fill('Office');
    await page.locator('#specificLocation').fill('Room 2');
    await page.locator('#fixtureType').selectOption('Troffer');
    eq((await page.locator('#fixtureSize option').allTextContents()).join('|'), 'Select size...|1x4|2x2|2x4|Custom', 'Troffer size list');
    await page.locator('#fixtureSize').selectOption('__custom__');
    await page.locator('#fixtureSizeCustom').fill('1x1');
    await page.locator('#lampType').selectOption('LED');
    await page.locator('#lampWattage').fill('25.5');
    await page.locator('#quantity').fill('12');
    await page.locator('#lampCount').fill('2');
    await page.locator('input[type=file][accept="image/*"]').setInputFiles({ name: 'test.png', mimeType: 'image/png', buffer: PNG });
    await page.getByRole('button', { name: 'View photo' }).first().waitFor({ timeout: 8000 });
    // thumbnail viewer + remove + re-add
    await page.getByRole('button', { name: 'View photo' }).first().click(); await settle(400);
    check(await page.getByRole('dialog', { name: 'Photo viewer' }).count() === 1, 'photo viewer should open from form thumbnail');
    await layout('photo-viewer-form');
    await page.keyboard.press('Escape'); await settle(200);
    await page.getByRole('button', { name: 'Remove photo' }).click();
    eq(await page.getByRole('button', { name: 'View photo' }).count(), 0, 'photo removed');
    await page.locator('input[type=file][accept="image/*"]').setInputFiles({ name: 'test.png', mimeType: 'image/png', buffer: PNG });
    await page.getByRole('button', { name: 'View photo' }).first().waitFor({ timeout: 8000 });
    await layout('entry-form-custom-size');
    await page.getByRole('button', { name: 'Save Entry' }).click(); await settle(900);
    await page.getByRole('button', { name: 'Add Another Entry' }).click(); await settle();

    // ---- entry 3: no burn hours -> blank kWh
    screen = 'entry-form-3';
    await entryBasics('Cold Store', 'High Bay', '4', '1', 'MH', '400', 'Suspended');
    await page.locator('#burnHours').fill('');
    await page.getByRole('button', { name: 'Save Entry' }).click(); await settle(900);
    await page.getByRole('button', { name: 'Add Another Entry' }).click(); await settle();
    // Back to site
    await page.getByRole('link', { name: /Back to Test Warehouse/ }).click(); await settle(700);

    // ---- site detail + kWh math
    screen = 'site-detail';
    // 40*2*32*4000/1000 = 10,240 ; 12*2*25.5*4000/1000 = 2,448 ; total 12,688 ; entry 3 has no burn hours -> blank
    has(await text(root), 'Total Energy Usage', 'energy banner label');
    has(await text(root), '12,688 kWh', 'site total kWh (10,240 + 2,448)');
    has(await text(root), '3 fixture entries', 'entry count');
    has(await text(root), 'In Progress', 'status badge');
    has(await text(root), 'Default burn hours 4,000', 'default burn hours shown');
    has(await text(root), "4' 2L 32w T8 IS", 'fixture summary shorthand (IS)');
    has(await text(root), '1x1 2L 25.5w LED PT', 'fixture summary shorthand (PT)');
    has(await text(root), '10,240', 'row kWh 10,240');
    has(await text(root), '2,448', 'row kWh 2,448');
    has(await text(root), 'Fixtures by Type', 'fixtures chart');
    has(await text(root), 'Lamps by Type', 'lamps chart');
    // lamps: T8 40*2=80, LED 12*2=24, MH 4*1=4 -> total 108 -> 74.1% / 22.2% / 3.7%
    const lampCard = root.locator('div').filter({ hasText: /^Lamps by Type/ }).last();
    const charts = await text(root);
    has(charts, '74.1%', 'lamp T8 percent'); has(charts, '22.2%', 'lamp LED percent'); has(charts, '3.7%', 'lamp MH percent');
    void lampCard;
    check(await root.locator('svg path').count() >= 6, 'donut chart slices not drawn');
    await layout('site-detail');
    // MH entry has no burn hours -> no kWh. Searching for it hides the banner.
    await page.getByLabel('Search entries').fill('Cold');
    has(await text(root), 'Showing 1 of 3', 'search shows 1 of 3');
    eq(await root.getByText('Total Energy Usage').count() + await root.getByText('Filtered Energy Usage').count(), 0, 'kWh banner for entry with no burn hours');
    await page.getByLabel('Search entries').fill('');
    // filters
    for (const [id, expectOpts] of [
      ['generalLocation', ['Cold Store', 'Office', 'Warehouse']],
      ['fixtureType', ['High Bay', 'Industrial Strip', 'Troffer']],
      ['lampType', ['LED', 'MH', 'T8']],
      ['mountingType', ['Suspended']],
      ['ceilingType', ['Open']],
    ]) {
      const opts = (await page.locator(`#filter-${id} option`).allTextContents()).filter((o) => o !== 'All').sort();
      eq(opts.join('|'), expectOpts.join('|'), `filter ${id} options`);
    }
    await page.locator('#filter-lampType').selectOption('LED');
    has(await text(root), 'Showing 1 of 3', 'LED filter count');
    has(await text(root), 'Filtered Energy Usage', 'filtered banner label');
    has(await text(root), '2,448 kWh', 'filtered kWh 2,448');
    await layout('site-detail-filtered');
    // export dialog follows filters: Excel
    await page.getByRole('button', { name: /^Export Filtered|^Export/ }).first().click(); await settle(400);
    has(await text(page.getByRole('dialog')), 'Export filtered entries', 'export dialog filtered title');
    await layout('export-dialog');
    const xl = await download(() => page.getByRole('button', { name: /Excel spreadsheet/ }).click(), 'site.xlsx');
    check(/\.xlsx$/.test(xl.name), `xlsx download name ${xl.name}`);
    {
      const wb = new ExcelJS.Workbook(); await wb.xlsx.readFile(xl.p);
      const names = wb.worksheets.map((w) => w.name);
      check(names.includes('Entries') && names.includes('Summary'), `workbook sheets: ${names}`);
      const vals = []; wb.getWorksheet('Entries').eachRow((r) => r.eachCell((c) => vals.push(c.value)));
      check(vals.some((v) => Number(v) === 2448), 'xlsx (filtered) should contain kWh 2448');
      check(!vals.some((v) => Number(v) === 10240), 'xlsx (filtered) must not contain unfiltered kWh 10240');
      check(wb.getWorksheet('Summary').getImages().length >= 2, 'summary sheet should have 2 chart images');
    }
    await page.getByRole('button', { name: /Export/ }).first().click(); await settle(300);
    const csv = await download(() => page.getByRole('button', { name: /CSV file/ }).click(), 'site.csv');
    check(/\.csv$/.test(csv.name), `csv download name ${csv.name}`);
    const csvText = fs.readFileSync(csv.p, 'utf8');
    has(csvText, 'Office', 'csv has filtered row'); check(!csvText.includes('Aisle 5'), 'filtered csv should not include unfiltered rows');
    // clear filters, then package
    await page.getByRole('button', { name: 'Clear filters' }).first().click(); await settle(200);
    has(await text(root), 'Showing 3 of 3', 'clear filters');
    await page.getByRole('button', { name: /Export/ }).first().click(); await settle(300);
    const pkg = await download(() => page.getByRole('button', { name: /Audit package/ }).click(), 'pkg.zip');
    check(/\.zip$/.test(pkg.name), `package name ${pkg.name}`);
    eq(fs.readFileSync(pkg.p).subarray(0, 2).toString(), 'PK', 'package is a zip');

    // photos
    screen = 'photo-viewer';
    eq(await page.getByRole('button', { name: 'View photos' }).count(), 2, 'photo buttons on site page (2 entries have photos)');
    await page.getByRole('button', { name: 'View photos' }).first().click(); await settle(500);
    const viewer = page.getByRole('dialog', { name: 'Photo viewer' });
    check(await viewer.count() === 1, 'photo viewer opens from site page');
    check(await viewer.locator('img').count() > 0, 'photo viewer shows an image');
    await layout('photo-viewer-site');
    await page.getByRole('button', { name: 'Close photo viewer' }).click(); await settle(200);

    // edit entry, filter remembered
    screen = 'edit-entry';
    await page.locator('#filter-lampType').selectOption('LED');
    await page.getByRole('button', { name: 'Edit entry' }).first().click(); await settle(500);
    eq(await page.locator('#fixtureSizeCustom').inputValue(), '1x1', 'custom size restored on edit');
    eq(await page.locator('#lampWattage').inputValue(), '25.5', 'decimal wattage preserved');
    check(await page.getByRole('button', { name: 'Cancel' }).count() === 1, 'Cancel button on edit');
    eq(await page.getByRole('button', { name: /^Copy$/ }).count(), 0, 'no copy-previous card when editing');
    await layout('entry-form-edit');
    await page.locator('#notes').fill('Edited note');
    await page.getByRole('button', { name: 'Save Changes' }).click(); await settle(700);
    screen = 'site-detail';
    eq(await page.locator('#filter-lampType').inputValue(), 'LED', 'filter remembered after edit');
    // search matches notes
    await page.locator('#filter-lampType').selectOption('');
    await page.getByLabel('Search entries').fill('Edited note');
    has(await text(root), 'Showing 1 of 3', 'search matches notes');
    await page.getByLabel('Clear search').click();

    // delete entry + undo
    screen = 'delete-undo';
    await page.getByLabel('Search entries').fill('Cold');
    await page.getByRole('button', { name: 'Delete entry' }).first().click(); await settle(400);
    has(await text(root), 'Showing 0 of 2', 'entry deleted');
    await layout('undo-toast');
    await page.getByRole('button', { name: 'Undo' }).click(); await settle(500);
    await page.getByLabel('Search entries').fill('');
    has(await text(root), 'Showing 3 of 3', 'undo restored entry');
    has(await text(root), '12,688 kWh', 'kWh unchanged after undo');

    // edit details dialog
    screen = 'edit-details';
    await page.getByRole('button', { name: 'Rename audit' }).click(); await settle(400);
    await layout('edit-details-dialog');
    await page.locator('#editName').fill('');
    check(await page.getByRole('dialog').getByRole('button', { name: 'Save', exact: true }).isDisabled(), 'Save disabled for blank name');
    await page.locator('#editName').fill('Test Warehouse North');
    await page.locator('#editHours').fill('3000');
    await page.getByRole('dialog').getByRole('button', { name: 'Save', exact: true }).click(); await settle(500);
    has(await text(root), 'Test Warehouse North', 'renamed');
    has(await text(root), 'Default burn hours 3,000', 'default burn hours updated');
    has(await text(root), '12,688 kWh', 'existing entries keep their hours after default changed');
    await page.getByRole('button', { name: 'Mark Complete' }).click(); await settle(400);
    has(await text(root), 'Complete', 'marked complete'); check(await page.getByRole('button', { name: 'Reopen' }).count() === 1, 'Reopen button appears');
    await page.getByRole('button', { name: 'Reopen' }).click(); await settle(300);
    has(await text(root), 'In Progress', 'reopened');

    // import the package we exported -> copy
    screen = 'dashboard';
    await page.getByRole('link', { name: 'Dashboard', exact: true }).click(); await settle(400);
    await page.locator('input[aria-label="Import audit package"]').setInputFiles(pkg.p); await settle(1500);
    has(await page.locator('h1').innerText(), '(copy)', 'imported audit is a copy');
    has(await text(root), 'Showing 3 of 3', 'imported entries');
    await page.getByRole('button', { name: 'View photos' }).first().click(); await settle(500);
    check(await page.getByRole('dialog', { name: 'Photo viewer' }).locator('img').count() > 0, 'imported photo opens');
    await page.keyboard.press('Escape'); await settle(200);

    // a second, empty site for search/sort tests
    await page.getByRole('link', { name: 'New Audit', exact: true }).first().click(); await settle(300);
    await page.locator('#siteName').fill('Alpha Annex');
    await page.getByRole('button', { name: /Continue to Add Fixtures/ }).click(); await settle(500);
    check(await page.locator('#burnHours').inputValue() === '', 'no burn hours prefill when site has no default');
    await entryBasics('Lobby', 'Troffer', '5', '1', 'LED', '20', 'Recessed');
    await page.locator('#burnHours').fill('1000');
    await page.getByRole('button', { name: 'Save Entry' }).click(); await settle(800);
    await page.getByRole('button', { name: 'Mark Audit Complete' }).click(); await settle(700);

    // ---- dashboard with data
    screen = 'dashboard';
    // 3 sites (north, north copy, Alpha). kWh: 12,688 x2 + 5*1*20*1000/1000 (=100) = 25,476. Entries 3+3+1 = 7. Fixtures 56*2+5 = 117.
    const tiles = await text(root.locator('div.grid').first());
    const tile = (label) => tiles.split('\n').map((s) => s.trim()).filter(Boolean);
    void tile;
    for (const [label, value] of [['Total Sites', '3'], ['Completed', '1'], ['In Progress', '2'], ['Entries', '7'], ['Fixtures', '117'], ['Total kWh', '25,476']]) {
      const card = root.locator('div.grid').first().locator('div', { has: page.getByText(label, { exact: true }) }).last();
      const t = (await card.innerText()).replace(/\s+/g, ' ');
      has(t, `${value} ${label}`, `dashboard tile ${label}`);
    }
    has(await text(root), 'Lighting Audit Dashboard', 'dashboard title');
    has(await text(root), 'Complete', 'complete badge'); has(await text(root), 'In Progress', 'in-progress badge');
    await layout('dashboard');
    eq(await root.locator('a[href*="/site/"]').first().innerText().then((t) => t.split('\n')[0]), 'Alpha Annex', 'newest first by default');
    await page.getByLabel('Sort sites').selectOption('name');
    eq(await root.locator('a[href*="/site/"]').first().innerText().then((t) => t.split('\n')[0]), 'Alpha Annex', 'name sort puts Alpha first');
    await page.getByLabel('Sort sites').selectOption('oldest');
    eq(await root.locator('a[href*="/site/"]').first().innerText().then((t) => t.split('\n')[0]), 'Test Warehouse North', 'oldest first');
    await page.getByLabel('Search sites').fill('annex');
    eq(await root.locator('a[href*="/site/"]').count(), 1, 'search "annex" matches one site');
    await page.getByLabel('Search sites').fill('zzz');
    has(await text(root), 'No sites match', 'search no match message');
    await layout('dashboard-search-empty');
    await page.getByLabel('Clear search').click();
    // Export All
    await page.getByRole('button', { name: /Export All/ }).click(); await settle(400);
    await layout('export-all-dialog');
    const all = await download(() => page.getByRole('button', { name: /Excel spreadsheet/ }).click(), 'all.xlsx');
    {
      const wb = new ExcelJS.Workbook(); await wb.xlsx.readFile(all.p);
      const names = wb.worksheets.map((w) => w.name);
      check(names.includes('All Entries'), `Export All sheets: ${names}`);
      const ws = wb.getWorksheet('All Entries');
      check(ws && ws.rowCount >= 8, `All Entries rows: ${ws && ws.rowCount}`);
    }
    await page.getByRole('button', { name: /Export All/ }).click(); await settle(300);
    const allCsv = await download(() => page.getByRole('button', { name: /CSV file/ }).click(), 'all.csv');
    has(fs.readFileSync(allCsv.p, 'utf8'), 'Alpha Annex', 'Export All csv has site names');
    // bad import
    fs.writeFileSync(path.join(tmp, 'bad.zip'), 'nope');
    await page.locator('input[aria-label="Import audit package"]').setInputFiles(path.join(tmp, 'bad.zip')); await settle(600);
    check(await page.getByRole('alert').count() > 0, 'bad import should show an error message');
    await layout('import-error');
    await page.getByRole('alert').getByRole('button').first().click({ timeout: 2000 }).catch(() => {});

    // ---- settings
    screen = 'settings';
    await page.getByRole('link', { name: 'Settings', exact: true }).click(); await settle(500);
    has(await text(root), 'Appearance', 'appearance card'); has(await text(root), 'Data Folder', 'data folder card'); has(await text(root), 'About Lumos', 'about card');
    has(await text(root), 'In use: Lumos Data', 'folder name'); has(await text(root), 'Version ', 'version number');
    has(await text(root), '3 audits, 7 entries', 'data folder counts');
    for (const t of THEMES) {
      await page.getByRole('button', { name: `Select ${t.label} theme` }).click(); await settle(300);
      eq(await page.evaluate(() => localStorage.getItem('lumos-theme')), t.key, `localStorage lumos-theme after ${t.label}`);
      const c = await page.evaluate(() => document.documentElement.className);
      check(t.key === 'light' ? !/dark|retro/.test(c) : c.includes(t.key), `html class "${c}" after choosing ${t.label}`);
      if (t.key === theme.key) await layout('settings');
    }
    await page.getByRole('button', { name: `Select ${theme.label} theme` }).click(); await settle(300);
    // Theme remembered after reload
    await page.reload(); await settle(900);
    eq(await page.evaluate(() => localStorage.getItem('lumos-theme')), theme.key, 'theme remembered after reload');
    has(await text(root), 'In use: Lumos Data', 'folder remembered after reload');
    // Move data to another folder
    await page.evaluate(() => localStorage.setItem('pickName', 'Lumos Moved'));
    await page.getByRole('button', { name: /Move my data/ }).click(); await settle(1200);
    has(await text(root), 'In use: Lumos Moved', 'moved data folder');
    has(await text(root), '3 audits, 7 entries', 'data intact after move');
    has(await text(root), 'Recent folders', 'recent folders list');
    await layout('settings-moved');

    // ---- delete audit
    screen = 'delete-audit';
    await page.getByRole('link', { name: 'Dashboard', exact: true }).click(); await settle(400);
    await page.getByLabel('Search sites').fill('(copy)');
    await root.locator('a[href*="/site/"]').first().click(); await settle(600);
    await page.getByRole('button', { name: 'Delete Audit' }).click(); await settle(400);
    has(await text(page.getByRole('dialog')), 'all 3 lighting entries', 'delete warning states entry count');
    await layout('delete-audit-dialog');
    await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click(); await settle(300);
    await page.getByRole('button', { name: 'Delete Audit' }).click(); await settle(300);
    await page.getByRole('dialog').getByRole('button', { name: 'Delete Audit' }).click(); await settle(700);
    check(/#\/$/.test(page.url()), `after delete expected dashboard, at ${page.url()}`);
    eq(await root.locator('a[href*="/site/"]').count(), 2, 'sites left after delete');
    has(await text(root.locator('div.grid').first()), '2', 'tiles updated');
    await layout('dashboard-after-delete');
  } catch (e) {
    fail(`aborted: ${e.message.split('\n')[0]}`);
    await shot('ABORTED');
  }
  screen = 'console';
  for (const e of errs) fail(`browser error: ${e}`);
  await ctx.close();
  fs.rmSync(tmp, { recursive: true, force: true });
  log(`  ${n} screenshots in ${dir}`);
}

(async () => {
  let server;
  if (args.includes('--serve')) {
    server = spawn('npx', ['vite', 'preview', '--port', '4173'], { cwd: ROOT, stdio: 'ignore' });
    for (let i = 0; i < 30 && !(await reachable(BASE)); i++) await new Promise((r) => setTimeout(r, 500));
  }
  if (!(await reachable(BASE))) {
    console.error(`Can't reach ${BASE}. Run "npm run build && npx vite preview --port 4173" first (or pass --serve).`);
    if (server) server.kill();
    process.exit(2);
  }
  const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
  try {
    for (const size of SIZES) for (const theme of THEMES) {
      if (ONLY && ONLY !== `${size.name}:${theme.key}`) continue;
      await runCombo(browser, size, theme);
    }
  } finally {
    await browser.close();
    if (server) server.kill();
  }
  console.log('\n==== SUMMARY ====');
  console.log(`Functional/console failures: ${failures.length}`);
  for (const f of failures) console.log(`  [${f.combo}] ${f.step}: ${f.msg}`);
  console.log(`Layout issues (distinct): ${layoutIssues.size}`);
  for (const v of layoutIssues.values()) console.log(`  ${v.kind}: ${v.example}\n      screens: ${[...v.screens].join(', ')}\n      runs: ${[...v.combos].join(', ')}`);
  console.log(`Screenshots: ${SHOTS}`);
  process.exit(failures.length || layoutIssues.size ? 1 : 0);
})();
