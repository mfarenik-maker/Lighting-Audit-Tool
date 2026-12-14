# Lumos

Lumos is a touch-friendly lighting audit app for Windows tablets. Audits are saved to a folder you choose. See [plan.md](plan.md) for the roadmap.

## Current status: Phase 0 (Surface test)

The app is currently a small test page that checks whether the approach works on a Surface tablet: installing from Edge, saving to a chosen folder (local or OneDrive), the camera, location, and working offline.

Published at: https://mfarenik-maker.github.io/Lighting-Audit-Tool/

## For developers

- `src/domain/`: data file format (`model.ts`), choice lists and calculations (`rules.ts`), data changes (`ops.ts`).
- `src/storage/`: the swappable file-access piece (`adapter.ts`, browser folder and in-memory versions), saving/loading with backups and the "changed elsewhere" check (`dataStore.ts`), remembered folders (`folders.ts`).

```
npm install
npm run dev      # local dev server
npm run build    # production build into dist/
npm test         # automated tests
```

Pushing to `main` publishes the app to GitHub Pages (see `.github/workflows/deploy.yml`). Pages must be set to deploy from **GitHub Actions** in the repository settings.
