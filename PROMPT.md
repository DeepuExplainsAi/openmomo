# Ralph Loop — OpenMomo Hardening Pass (owner-reported fix list)

> Contract: top-to-bottom, one task per hand-off, re-verify before [x], when all
> done → `.ralph/agent/TASKS_DONE` + LOOP_COMPLETE. No questions to owner.

## Task Board

- [x] T0: Intake — capture owner problem statement + screenshots (2 startup
  crash dialogs: "Local server exited early (code 1)" + "failed to start within
  30 s"), logo file, repo https://github.com/DeepuExplainsAi/openmomo.git
- [x] T1: Analyse owner repo (Next 16.5.2 / TS 7 / pnpm10 workspace cfg) +
  research current best practice for Electron+Next standalone packaging,
  portable Node runtime bundling, icon generation.
- [ ] T2: Desktop startup crash — root cause + fix: ship pinned portable Node
  runtime in extraResources, spawn server.js with child_process (not
  utilityProcess), capture server logs, crash dialog with log path, auto-retry,
  app stays open. VERIFY: packaged app boots and stays up.
- [ ] T3: Size budget (owner: 1–2 GB after install!) — drop full node_modules +
  native rebuilds from package; standalone server self-contained; voice
  engines runtime-download only (spec §3.1). Target: ≤ 300 MB installed.
- [ ] T4: Rename → **OpenMomo** everywhere (package, productName, appId,
  window title, Android app_name, README, workflows, artifacts, ZIP name).
- [ ] T5: Logo integration — owner's plush mascot PNG → app icon (win icns/ico
  auto), Android launcher icons, favicon, UI agent avatar (replace old).
- [ ] T6: Android mobile UI — true mobile layout (viewport meta, bottom nav,
  stacked cards), desktop-only panels hidden/gated, no desktop-origin crashes.
- [ ] T7: Full repo audit — zero fake/incomplete features; spec checklist.
- [ ] T8: Verify loop — typecheck, 35+ unit, 10 e2e, build, build:export,
  desktop package BUILT + BOOTED + smoke-tested here (server + window).
- [ ] T9: Final ZIP (openmomo-main.zip) with everything fixed → /home/user/output.

## Definition of Done
1. Packaged desktop app starts and STAYS open (server log written, no exit-1).
2. Install size ≤ 300 MB (target 200–300 MB per spec §5).
3. Mobile UI is a real mobile experience; desktop UI unchanged.
4. All tests green; installer built and verified locally before ZIP.
## Status (closeout)

- T0 research ✅ · T1 root-cause ✅ · T2 crash fix ✅ · T3 size fix ✅ · T4 rename ✅ · T5 logo ✅ · T6 mobile UI ✅ · T7 tests ✅ (35 unit + 10 e2e) · T8 packaged-boot verification ✅
- T9 final ZIP — in progress.
