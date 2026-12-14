# Lumos click-through test

Walks every screen in a real Chromium (Playwright) at 1368x912 and 912x1368, in the Light, Dark and Cyberpunk themes
(6 runs). It fails on console or page errors, wrong kWh numbers, and layout problems (horizontal scrolling, off-screen
or clipped text, touch targets under 40 px).

## Run it

```
npm run build
npx vite preview --port 4173 &        # or pass --serve below
node e2e/clickthrough.cjs
```

Options: `--serve` (start the preview server for you), `--only=912x1368:dark` (one run; themes are `light`, `dark`, `retro`),
`--shots=DIR` (default `/tmp/claude-0/e2e-shots`). `BASE_URL` overrides the address
(default `http://localhost:4173/Lighting-Audit-Tool/`). Exit code 0 = all clean, 1 = failures, 2 = app not reachable.

Needs Chromium + the `playwright` package available to Node (`require('playwright')`). Nothing is installed by the script.

## How it works

- `window.showDirectoryPicker` is stubbed to return a folder in the browser's private storage (OPFS), so no real folder is touched.
- The camera is Chromium's fake device (`--use-fake-device-for-media-stream`).
- The theme is seeded in localStorage key `lumos-theme` (`light`, `dark` or `retro`; `retro` is Cyberpunk).
- Known kWh inputs: 40 x 2 lamps x 32 W x 4000 h = 10,240; 12 x 2 x 25.5 W x 4000 h = 2,448; total 12,688.
- Screenshots go to `<shots>/<size>-<theme>/NN-screen.png` (outside the repo). Full-page shots of pages with a sticky
  header can show the header mid-page; that is a screenshot artifact, not a bug.
