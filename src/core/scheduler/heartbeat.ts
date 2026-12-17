/**
 * Heartbeat & Cron daemon (spec §7 Phase 1). Runs on a 60-second tick inside
 * the app process (Next server on desktop, in-process bridge on Android):
 *  - executes due scheduled tasks through the local chat engine,
 *  - honors HEARTBEAT.md proactive-autonomy rules,
 *  - records cron_runs history for observability.
 */
import { loadState, saveState, updateState, readWorkspaceFiles } from "@/core/storage/state-store";
import { getDb } from "@/core/storage/db";
import { nextCronRun, cronMatches, CADENCE_CRON } from "./cron";
import { runChatOnce } from "@/core/chat/engine";
import { sanitizeErrorMessage } from "@/lib/security";

let tickTimer: NodeJS.Timeout | null = null;
let lastHeartbeatMinute = -1;

function logRun(taskId: string, status: "completed" | "failed", summary: string): void {
  const db = getDb();
  db.run("INSERT INTO cron_runs(id, task_id, started_at, finished_at, status, summary) VALUES(?,?,?,?,?,?)", [
    `run-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    taskId,
    Date.now(),
    Date.now(),
    status,
    summary.slice(0, 500),
  ]);
  // Bounded history
  db.run("DELETE FROM cron_runs WHERE id NOT IN (SELECT id FROM cron_runs ORDER BY started_at DESC LIMIT 100)");
}

/** Parses HEARTBEAT.md for "every <n> minutes: <prompt>" style rules. */
export function parseHeartbeatRules(doc: string): { everyMinutes: number; prompt: string }[] {
  const rules: { everyMinutes: number; prompt: string }[] = [];
  for (const line of doc.split("\n")) {
    const m = /^\s*[-*]\s*(?:every\s+)?(\d+)\s*(?:min|minutes?|m)\s*[:\-]\s*(.+)$/i.exec(line);
    if (m) rules.push({ everyMinutes: Math.max(1, Number(m[1])), prompt: m[2].trim() });
  }
  return rules;
}

export async function runScheduledTask(taskId: string): Promise<{ ok: boolean; summary: string }> {
  const state = loadState();
  const task = state.scheduledTasks.find((t) => t.id === taskId);
  if (!task) return { ok: false, summary: "Task not found." };
  try {
    const res = await runChatOnce({ threadId: "main-chat", content: task.prompt });
    const summary = (res.text || "Completed.").slice(0, 300);
    updateState((s) => {
      const t = s.scheduledTasks.find((x) => x.id === taskId);
      if (t) t.lastRunAt = new Date().toLocaleString();
      s.activityLog.unshift({
        id: `act-${Date.now()}`,
        title: `Scheduled · ${task.title}`,
        summary,
        timeLabel: "Just now",
        status: "completed",
      });
    });
    logRun(taskId, "completed", summary);
    return { ok: true, summary };
  } catch (err) {
    const msg = sanitizeErrorMessage(err);
    logRun(taskId, "failed", msg);
    updateState((s) => {
      s.activityLog.unshift({
        id: `act-${Date.now()}`,
        title: `Scheduled · ${task.title}`,
        summary: msg,
        timeLabel: "Just now",
        status: "failed",
      });
    });
    return { ok: false, summary: msg };
  }
}

async function tick(): Promise<void> {
  try {
    const state = loadState();

    // 1. Due scheduled tasks
    for (const task of state.scheduledTasks) {
      if (!task.enabled) continue;
      const cronExpr = task.cronExpr || CADENCE_CRON[task.cadence] || "0 9 * * *";
      if (cronMatches(cronExpr)) {
        await runScheduledTask(task.id);
      }
    }

    // 2. Heartbeat rules from HEARTBEAT.md (minute-aligned)
    const minuteOfDay = new Date().getHours() * 60 + new Date().getMinutes();
    if (minuteOfDay !== lastHeartbeatMinute) {
      lastHeartbeatMinute = minuteOfDay;
      const rules = parseHeartbeatRules(readWorkspaceFiles().heartbeat);
      for (const rule of rules) {
        if (minuteOfDay % rule.everyMinutes === 0) {
          await runChatOnce({ threadId: "main-chat", content: `[heartbeat] ${rule.prompt}` });
        }
      }
    }

    // 3. Refresh nextRun labels (stored in kv for cheap UI reads)
    const db = getDb();
    for (const task of state.scheduledTasks) {
      const next = nextCronRun(task.cronExpr || CADENCE_CRON[task.cadence] || "0 9 * * *");
      db.run("UPDATE scheduled_tasks SET next_run_at = ? WHERE id = ?", [next, task.id]);
    }
    saveState(loadState());
  } catch {
    /* the daemon must never crash the app */
  }
}

/** Starts the background daemon (60 s tick). Safe to call once per process. */
export function startHeartbeatDaemon(): void {
  if (tickTimer) return;
  tickTimer = setInterval(() => void tick(), 60_000);
  tickTimer.unref?.();
}

export function stopHeartbeatDaemon(): void {
  if (tickTimer) {
    clearInterval(tickTimer);
    tickTimer = null;
  }
}
