# OpenMomo — Build Guide

OpenMomo (formerly OpenMUSE) — proprietary, local-first, zero-cloud personal
companion. Desktop (Electron) + Android (Capacitor).

## Prerequisites

- Node.js ≥ 22.13 (the repo pins `engines.node`; Node 24 recommended —
  the server uses the built-in `node:sqlite` module)
- pnpm 12 (`npm i -g pnpm@12`)
- For Android APKs: Android Studio / SDK 34+

## Install & develop

```bash
pnpm install
node node_modules/electron/install.js   # fetches the Electron binary
pnpm dev                                # web UI on http://localhost:3000
```

## Tests

```bash
pnpm typecheck     # TypeScript gate
pnpm test          # 35 unit tests (engine, storage, providers, voice, security)
pnpm test:e2e      # 10 end-to-end API tests against the production server
```

## Desktop installers

```bash
node scripts/build-desktop.mjs --target linux   # → dist/OpenMomo-*.AppImage
node scripts/build-desktop.mjs --target win     # → dist/OpenMomo-Setup-*.exe + Portable
node scripts/build-desktop.mjs --target mac     # → dist/OpenMomo-*-mac-*.dmg
```

The script:

1. builds the Next.js server as a **self-contained standalone** bundle,
2. makes it **relocatable** (all build-machine absolute paths are rewritten —
   this is the fix for the historical *"Local server exited early (code 1)"*
   crash at `resources\server\server.js`),
3. downloads a **pinned, SHA-256-verified portable Node runtime**
   (`resources/node-runtime/`) so the app never depends on any system Node,
4. stages a minimal app (no `node_modules` — the old 1–2 GB install bug),
5. runs electron-builder (locales pruned via `scripts/after-pack.cjs`).

Installed size stays inside the 200–300 MB budget (Linux AppImage ≈ 170 MB,
installed footprint ≈ 270 MB).

> **Note for Windows installers:** the NSIS/portable containers must be built
> on Windows (native makensis). Cross-building them from Linux/macOS needs
> wine for the uninstaller extraction step. The GitHub Actions workflow
> `.github/workflows/release.yml` builds all platforms on `windows-latest`,
> `macos-latest` and `ubuntu-latest`. The unpacked app produced on any OS is
> complete either way (`dist/win-unpacked`, `dist/linux-unpacked`).

## Android

```bash
pnpm build:export     # static UI export → out/
npx cap sync android  # copies into android/ and syncs plugins
cd android && ./gradlew assembleDebug
```

The Android UI is mobile-first (slide-over thread drawer, tab-strip settings,
bottom navigation). Desktop-origin features that cannot run on mobile return
structured "desktop only" results instead of crashing (see
`src/core/mobile/bridge.ts`).

## App data

All runtime state lives under one directory (default `~/.app-data`, override
with `OPENMOMO_DATA_DIR`; the legacy `OPENMUSE_DATA_DIR` is still honoured):

```
openmomo.db  vault.key  workspace/ (SOUL.md MEMORY.md HEARTBEAT.md …)
blobs/  logs/  runtimes/  voices/  media/  tmp/
```

The background janitor enforces the storage budget and prunes expired blobs.
