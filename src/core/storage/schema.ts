/**
 * SQLite schema (spec §5.1) + one-shot migration from the legacy
 * `data/openmomo-state.json` flat file into normalized tables.
 *
 * Growth discipline:
 *  - high-volume collections (messages, activity, media, logs) live in tables
 *    with bounded cleanup driven by src/core/storage/janitor.ts;
 *  - large payloads are stored as content-addressed blobs (blob-store.ts) and
 *    only compact references live in rows (spec §5.3).
 */
import fs from "node:fs";
import path from "node:path";
import type { LocalDatabase } from "./db";

export const SCHEMA_VERSION = 1;

const DDL = `
CREATE TABLE IF NOT EXISTS meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS state_sections (
  section TEXT PRIMARY KEY,
  json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS threads (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  kind TEXT NOT NULL,
  channel_type TEXT,
  channel_meta TEXT,
  shared_memory INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY,
  thread_id TEXT NOT NULL REFERENCES threads(id) ON DELETE CASCADE,
  role TEXT NOT NULL,
  content TEXT NOT NULL,
  timestamp TEXT NOT NULL,
  via_voice INTEGER NOT NULL DEFAULT 0,
  tool_traces TEXT,
  approval_id TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_messages_thread ON messages(thread_id, created_at);

CREATE TABLE IF NOT EXISTS approvals (
  id TEXT PRIMARY KEY,
  thread_id TEXT NOT NULL,
  tool_name TEXT NOT NULL,
  toolkit TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  args TEXT NOT NULL,
  status TEXT NOT NULL,
  created_at TEXT NOT NULL,
  result TEXT
);

CREATE TABLE IF NOT EXISTS approval_policies (
  toolkit TEXT NOT NULL,
  tool_name TEXT NOT NULL,
  policy TEXT NOT NULL CHECK (policy IN ('always_allow','deny')),
  updated_at TEXT NOT NULL,
  PRIMARY KEY (toolkit, tool_name)
);

CREATE TABLE IF NOT EXISTS approvals_history (
  id TEXT PRIMARY KEY,
  toolkit TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  policy TEXT NOT NULL,
  time_ago TEXT NOT NULL,
  tool_name TEXT,
  result TEXT,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS scheduled_tasks (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  cadence TEXT NOT NULL,
  cron_expr TEXT NOT NULL,
  prompt TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1,
  next_run_at INTEGER,
  last_run_at INTEGER
);

CREATE TABLE IF NOT EXISTS cron_runs (
  id TEXT PRIMARY KEY,
  task_id TEXT NOT NULL,
  started_at INTEGER NOT NULL,
  finished_at INTEGER,
  status TEXT NOT NULL,
  summary TEXT
);
CREATE INDEX IF NOT EXISTS idx_cron_runs_task ON cron_runs(task_id, started_at);

CREATE TABLE IF NOT EXISTS activity_log (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  time_label TEXT NOT NULL,
  status TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_activity_created ON activity_log(created_at);

CREATE TABLE IF NOT EXISTS emails (
  id TEXT PRIMARY KEY,
  thread_id TEXT,
  from_addr TEXT NOT NULL,
  to_addr TEXT NOT NULL,
  subject TEXT NOT NULL,
  snippet TEXT NOT NULL,
  body TEXT NOT NULL,
  date_label TEXT NOT NULL,
  direction TEXT NOT NULL,
  verified INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS feed_items (
  id TEXT PRIMARY KEY,
  icon TEXT NOT NULL,
  title TEXT NOT NULL,
  time_ago TEXT NOT NULL,
  link_label TEXT NOT NULL,
  link_url TEXT NOT NULL,
  body_after_link TEXT NOT NULL,
  code_snippet TEXT,
  body_after_code TEXT,
  preview_image TEXT,
  liked INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS ideas (
  id TEXT PRIMARY KEY,
  section TEXT NOT NULL,
  icon TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  linked_goal TEXT,
  steps TEXT NOT NULL,
  tools_required TEXT NOT NULL,
  dismissed INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS goals (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  completed INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS podcasts (
  id TEXT PRIMARY KEY,
  number INTEGER NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  duration_label TEXT NOT NULL,
  duration_seconds INTEGER NOT NULL,
  cover_image TEXT NOT NULL,
  audio_path TEXT,
  script TEXT,
  published_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS spaces (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  icon TEXT NOT NULL,
  pinned INTEGER NOT NULL DEFAULT 0,
  badge_text TEXT NOT NULL,
  badge_tone TEXT NOT NULL,
  description TEXT NOT NULL,
  meta TEXT NOT NULL,
  prompt TEXT NOT NULL,
  refresh_schedule TEXT NOT NULL,
  refreshed_label TEXT NOT NULL,
  kpis TEXT NOT NULL,
  needs_input TEXT NOT NULL,
  radar TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS documents (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  subtitle TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  content TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS media (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  subtitle TEXT NOT NULL,
  badge TEXT NOT NULL,
  src TEXT NOT NULL,
  share_url TEXT,
  sha256 TEXT,
  pinned INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  last_used_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_media_sha ON media(sha256);

CREATE TABLE IF NOT EXISTS blobs (
  sha256 TEXT PRIMARY KEY,
  rel_path TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  ref_count INTEGER NOT NULL DEFAULT 0,
  ttl_at INTEGER,
  pinned INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  level TEXT NOT NULL,
  message TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_logs_created ON logs(created_at);

CREATE TABLE IF NOT EXISTS providers (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('api_key','subscription','local')),
  name TEXT NOT NULL,
  base_url TEXT NOT NULL,
  default_model TEXT,
  key_ref TEXT,
  meta TEXT NOT NULL DEFAULT '{}',
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS models (
  id TEXT PRIMARY KEY,
  provider_id TEXT NOT NULL,
  model_id TEXT NOT NULL,
  label TEXT NOT NULL,
  context_length INTEGER,
  pricing TEXT,
  is_free INTEGER NOT NULL DEFAULT 0,
  source TEXT NOT NULL,
  fetched_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_models_provider ON models(provider_id, is_free DESC);

CREATE TABLE IF NOT EXISTS runtimes (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  version TEXT NOT NULL,
  install_path TEXT NOT NULL,
  sha256 TEXT NOT NULL,
  status TEXT NOT NULL,
  last_used_at INTEGER,
  meta TEXT NOT NULL DEFAULT '{}'
);

CREATE TABLE IF NOT EXISTS voice_packs (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('tts','stt')),
  engine TEXT NOT NULL,
  install_path TEXT NOT NULL,
  sha256 TEXT NOT NULL,
  size_bytes INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL,
  meta TEXT NOT NULL DEFAULT '{}'
);

CREATE TABLE IF NOT EXISTS kv (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
`;

export function ensureSchema(db: LocalDatabase): void {
  db.transaction(() => {
    db.exec(DDL);
    db.run(
      "INSERT INTO meta(key, value) VALUES('schema_version', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
      [String(SCHEMA_VERSION)]
    );
  });
}

/** True if the legacy JSON state file exists and has not been imported yet. */
export function needsLegacyMigration(db: LocalDatabase, legacyPath: string): boolean {
  const done = db.get<{ value: string }>("SELECT value FROM meta WHERE key = 'legacy_migration'");
  if (done?.value === "done") return false;
  return fs.existsSync(legacyPath);
}

/**
 * Imports the legacy `openmomo-state.json` (pre-SQLite builds) into tables.
 * Idempotent: records completion in meta.
 */
export function migrateLegacyJson(db: LocalDatabase, legacyPath: string): boolean {
  if (!needsLegacyMigration(db, legacyPath)) return false;
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(fs.readFileSync(legacyPath, "utf8")) as Record<string, unknown>;
  } catch {
    db.run("INSERT INTO meta(key,value) VALUES('legacy_migration','failed') ON CONFLICT(key) DO UPDATE SET value=excluded.value");
    return false;
  }

  db.transaction(() => {
    const section = (name: string, value: unknown) => {
      if (value !== undefined) {
        db.run(
          "INSERT INTO state_sections(section, json, updated_at) VALUES(?,?,?) ON CONFLICT(section) DO UPDATE SET json=excluded.json, updated_at=excluded.updated_at",
          [name, JSON.stringify(value ?? null), new Date().toISOString()]
        );
      }
    };
    section("companion", parsed.companion);
    section("settings", parsed.settings);

    const threads = Array.isArray(parsed.threads) ? (parsed.threads as Record<string, unknown>[]) : [];
    threads.forEach((t, idx) => {
      const id = String(t.id || `thread-${idx}`);
      db.run(
        "INSERT OR REPLACE INTO threads(id,title,kind,channel_type,channel_meta,shared_memory,updated_at,sort_order) VALUES(?,?,?,?,?,?,?,?)",
        [
          id,
          String(t.title || "Untitled"),
          String(t.kind || "side"),
          (t.channelType as string) ?? null,
          (t.channelMeta as string) ?? null,
          t.sharedMemory ? 1 : 0,
          String(t.updatedAt || "New"),
          idx,
        ]
      );
      const msgs = Array.isArray(t.messages) ? (t.messages as Record<string, unknown>[]) : [];
      msgs.forEach((m, mi) => {
        db.run(
          "INSERT OR REPLACE INTO messages(id,thread_id,role,content,timestamp,via_voice,tool_traces,approval_id,created_at) VALUES(?,?,?,?,?,?,?,?,?)",
          [
            String(m.id || `${id}-m${mi}`),
            id,
            String(m.role || "user"),
            String(m.content || ""),
            String(m.timestamp || ""),
            m.viaVoice ? 1 : 0,
            m.toolTraces ? JSON.stringify(m.toolTraces) : null,
            (m.approvalId as string) ?? null,
            Date.now() - (msgs.length - mi) * 1000,
          ]
        );
      });
    });

    const insertSimple = (table: string, rows: unknown, fn: (r: Record<string, unknown>, i: number) => void) => {
      if (Array.isArray(rows)) (rows as Record<string, unknown>[]).forEach(fn);
    };

    insertSimple("approvals", parsed.pendingApprovals, (a) => {
      db.run(
        "INSERT OR REPLACE INTO approvals(id,thread_id,tool_name,toolkit,title,description,args,status,created_at,result) VALUES(?,?,?,?,?,?,?,?,?,?)",
        [
          String(a.id),
          String(a.threadId || ""),
          String(a.toolName || ""),
          String(a.toolkit || ""),
          String(a.title || ""),
          String(a.description || ""),
          JSON.stringify(a.args ?? {}),
          String(a.status || "pending"),
          String(a.createdAt || "Just now"),
          (a.result as string) ?? null,
        ]
      );
    });

    insertSimple("approvals_history", parsed.approvalsHistory, (a, i) => {
      db.run(
        "INSERT OR REPLACE INTO approvals_history(id,toolkit,title,description,policy,time_ago,tool_name,result,created_at) VALUES(?,?,?,?,?,?,?,?,?)",
        [
          String(a.id || `ah-${i}`),
          String(a.toolkit || ""),
          String(a.title || ""),
          String(a.description || ""),
          String(a.policy || "Allowed"),
          String(a.timeAgo || "Just now"),
          (a.toolName as string) ?? null,
          (a.result as string) ?? null,
          Date.now() - i * 60_000,
        ]
      );
    });

    insertSimple("scheduled_tasks", parsed.scheduledTasks, (t) => {
      db.run(
        "INSERT OR REPLACE INTO scheduled_tasks(id,title,cadence,cron_expr,prompt,enabled,next_run_at,last_run_at) VALUES(?,?,?,?,?,?,?,?)",
        [
          String(t.id),
          String(t.title || "Task"),
          String(t.cadence || "Daily"),
          String(t.cronExpr || "0 9 * * *"),
          String(t.prompt || ""),
          t.enabled === false ? 0 : 1,
          null,
          t.lastRunAt ? Date.now() : null,
        ]
      );
    });

    insertSimple("activity_log", parsed.activityLog, (a, i) => {
      db.run(
        "INSERT OR REPLACE INTO activity_log(id,title,summary,time_label,status,created_at) VALUES(?,?,?,?,?,?)",
        [
          String(a.id || `act-${i}`),
          String(a.title || ""),
          String(a.summary || ""),
          String(a.timeLabel || "Just now"),
          String(a.status || "completed"),
          Date.now() - i * 60_000,
        ]
      );
    });

    insertSimple("emails", parsed.emails, (e, i) => {
      db.run(
        "INSERT OR REPLACE INTO emails(id,thread_id,from_addr,to_addr,subject,snippet,body,date_label,direction,verified,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
        [
          String(e.id || `em-${i}`),
          (e.threadId as string) ?? null,
          String(e.from || ""),
          String(e.to || ""),
          String(e.subject || ""),
          String(e.snippet || ""),
          String(e.body || ""),
          String(e.dateLabel || "Just now"),
          String(e.direction || "inbound"),
          e.verified ? 1 : 0,
          Date.now() - i * 60_000,
        ]
      );
    });

    insertSimple("feedItems", parsed.feedItems, (f, i) => {
      db.run(
        "INSERT OR REPLACE INTO feed_items(id,icon,title,time_ago,link_label,link_url,body_after_link,code_snippet,body_after_code,preview_image,liked,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",
        [
          String(f.id || `fd-${i}`),
          String(f.icon || "✦"),
          String(f.title || ""),
          String(f.timeAgo || "Just now"),
          String(f.linkLabel || ""),
          String(f.linkUrl || ""),
          String(f.bodyAfterLink || ""),
          (f.codeSnippet as string) ?? null,
          (f.bodyAfterCode as string) ?? null,
          (f.previewImage as string) ?? null,
          f.liked ? 1 : 0,
          Date.now() - i * 60_000,
        ]
      );
    });

    insertSimple("ideas", parsed.ideas, (d, i) => {
      db.run(
        "INSERT OR REPLACE INTO ideas(id,section,icon,title,description,linked_goal,steps,tools_required,dismissed,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)",
        [
          String(d.id || `idea-${i}`),
          String(d.section || "main"),
          String(d.icon || "✦"),
          String(d.title || ""),
          String(d.description || ""),
          (d.linkedGoal as string) ?? null,
          JSON.stringify(d.steps ?? []),
          JSON.stringify(d.toolsRequired ?? []),
          d.dismissed ? 1 : 0,
          Date.now() - i * 60_000,
        ]
      );
    });

    insertSimple("goals", parsed.goals, (g, i) => {
      db.run(
        "INSERT OR REPLACE INTO goals(id,title,description,completed,updated_at,created_at) VALUES(?,?,?,?,?,?)",
        [
          String(g.id || `g-${i}`),
          String(g.title || ""),
          String(g.description || ""),
          g.completed ? 1 : 0,
          String(g.updatedAt || "Just now"),
          Date.now() - i * 60_000,
        ]
      );
    });

    insertSimple("podcasts", parsed.podcasts, (p, i) => {
      db.run(
        "INSERT OR REPLACE INTO podcasts(id,number,title,description,duration_label,duration_seconds,cover_image,audio_path,script,published_at) VALUES(?,?,?,?,?,?,?,?,?,?)",
        [
          String(p.id || `pod-${i}`),
          Number(p.number || i + 1),
          String(p.title || ""),
          String(p.description || ""),
          String(p.durationLabel || "0 min"),
          Number(p.durationSeconds || 0),
          String(p.coverImage || "/assets/design/podcast-cover-1.svg"),
          (p.audioUrl as string) ?? null,
          (p.script as string) ?? null,
          String(p.publishedAt || "Just now"),
        ]
      );
    });

    insertSimple("spaces", parsed.spaces, (s, i) => {
      db.run(
        "INSERT OR REPLACE INTO spaces(id,name,icon,pinned,badge_text,badge_tone,description,meta,prompt,refresh_schedule,refreshed_label,kpis,needs_input,radar,sort_order) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
        [
          String(s.id || `sp-${i}`),
          String(s.name || ""),
          String(s.icon || "✦"),
          s.pinned ? 1 : 0,
          String(s.badgeText || ""),
          String(s.badgeTone || "neutral"),
          String(s.description || ""),
          String(s.meta || ""),
          String(s.prompt || ""),
          String(s.refreshSchedule || "Manual"),
          String(s.refreshedLabel || "Never"),
          JSON.stringify(s.kpis ?? []),
          JSON.stringify(s.needsInput ?? []),
          JSON.stringify(s.radar ?? []),
          i,
        ]
      );
    });

    insertSimple("documents", parsed.documents, (d, i) => {
      db.run(
        "INSERT OR REPLACE INTO documents(id,title,subtitle,updated_at,content) VALUES(?,?,?,?,?)",
        [
          String(d.id || `doc-${i}`),
          String(d.title || ""),
          String(d.subtitle || ""),
          String(d.updatedAt || "Just now"),
          String(d.content || ""),
        ]
      );
    });

    insertSimple("media", parsed.media, (m, i) => {
      db.run(
        "INSERT OR REPLACE INTO media(id,kind,title,subtitle,badge,src,share_url,sha256,pinned,created_at,last_used_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
        [
          String(m.id || `media-${i}`),
          String(m.kind || "image"),
          String(m.title || ""),
          String(m.subtitle || ""),
          String(m.badge || ""),
          String(m.src || ""),
          (m.shareUrl as string) ?? null,
          null,
          0,
          Date.now() - i * 60_000,
          Date.now() - i * 60_000,
        ]
      );
    });

    db.run("INSERT INTO meta(key,value) VALUES('legacy_migration','done') ON CONFLICT(key) DO UPDATE SET value=excluded.value");
  });

  // Preserve the raw file as an auditable backup, then remove it from the live dir.
  try {
    fs.renameSync(legacyPath, `${legacyPath}.migrated-${Date.now()}.bak`);
  } catch {
    /* non-fatal */
  }
  return true;
}

export function legacyJsonPath(): string {
  return path.join(process.cwd(), "data", "openmomo-state.json");
}
