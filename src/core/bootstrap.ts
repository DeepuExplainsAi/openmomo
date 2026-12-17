/**
 * Server-only backbone bootstrap (spec §7 Phase 1).
 * Starts the local-first daemons exactly once per server process:
 *  - SQLite schema + legacy JSON migration (spec §5.1)
 *  - Storage janitor startup + 24 h sweep (spec §5.2)
 *  - Heartbeat & cron scheduler daemon (spec §7 Phase 1)
 *  - Background runtime update check (spec §3.1)
 *
 * Called from server entry points (page.tsx render + API routes + Electron main).
 * NEVER import this from a client component.
 */
import { initStore } from "@/core/storage/state-store";
import { startJanitorScheduler } from "@/core/storage/janitor";
import { startHeartbeatDaemon } from "@/core/scheduler/heartbeat";

let started = false;

export function ensureBackboneStarted(): void {
  if (started || typeof window !== "undefined") return;
  started = true;

  initStore();
  startJanitorScheduler();
  startHeartbeatDaemon();

  // Fire-and-forget background update check (spec §3.1).
  void import("@/core/providers/runtime-manager")
    .then((m) => m.checkRuntimeUpdates())
    .catch(() => undefined);
}
