/**
 * State persistence over SQLite (spec §5.1) — drop-in replacement for the
 * legacy `data/openmuse-state.json` flat file. Keeps the exact object shape
 * the UI consumes (OpenMuseState) while persisting to normalized tables.
 */
import type {
  ApprovalHistoryItem,
  ChatMessage,
  ChatThread,
  CompanionProfile,
  EmailMessage,
  FeedItem,
  GoalItem,
  IdeaItem,
  IntegrationStatus,
  MediaAssetItem,
  OpenMuseState,
  PodcastEpisode,
  RuntimeSettings,
  ScheduledTask,
  SpaceItem,
  DocumentItem,
  ActivityLogItem,
  PendingApproval,
} from "@/lib/types";
import { getDb, getAppDataDir, type LocalDatabase } from "./db";
import { ensureSchema, legacyJsonPath, migrateLegacyJson } from "./schema";
import { getStorageUsage } from "./janitor";
import fs from "node:fs";
import path from "node:path";

let schemaReady = false;

export function initStore(db: LocalDatabase = getDb()): void {
  if (schemaReady) return;
  ensureSchema(db);
  migrateLegacyJson(db, legacyJsonPath());
  schemaReady = true;
}

export function formatShortDate(d: Date): string {
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const yy = String(d.getFullYear()).slice(-2);
  return `${mm}.${dd}.${yy}`;
}

function nowTimeLabel(): string {
  return new Date().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}

function sectionGet<T>(db: LocalDatabase, name: string): T | null {
  const row = db.get<{ json: string }>("SELECT json FROM state_sections WHERE section = ?", [name]);
  if (!row) return null;
  try {
    return JSON.parse(row.json) as T;
  } catch {
    return null;
  }
}

function sectionSet(db: LocalDatabase, name: string, value: unknown): void {
  db.run(
    "INSERT INTO state_sections(section, json, updated_at) VALUES(?,?,?) ON CONFLICT(section) DO UPDATE SET json=excluded.json, updated_at=excluded.updated_at",
    [name, JSON.stringify(value ?? null), new Date().toISOString()]
  );
}

/**
 * Clean from-scratch initial state — zero pre-populated personal data.
 * (Spec §2: no Orgo; spec §4.2: no ElevenLabs — voice packs are local.)
 */
export function createInitialState(): OpenMuseState {
  return {
    companion: {
      name: "Muse",
      vibe: "Calm and steady",
      emoji: "✦",
      avatarUrl: "/assets/design/companion-headshot.svg",
      standingAvatarUrl: "/assets/design/companion-standing.svg",
      voiceId: "local-piper-en-us-amy",
      voiceName: "Local Voice (download in Settings)",
      cohostVoiceId: "local-piper-en-us-ryan",
    },
    settings: {
      llmProvider: "",
      llmModel: "",
      customBaseUrl: "",
      openclawGatewayUrl: process.env.OPENCLAW_GATEWAY_URL || "",
      composioEntityId: process.env.COMPOSIO_ENTITY_ID || "openmuse-user",
      composioAlwaysAllow: [],
      agentMailInboxId: process.env.AGENTMAIL_INBOX_ID || "",
      feedPrompt:
        "Make me a feed about my interests. Keep the tone clear and direct. Ensure it is quick to skim. Try to avoid clickbait.",
      feedSyncPodcast: false,
      invitesRemaining: 3,
      mobileShellEnabled: false,
      storageBudgetMb: 300,
      activeSubscription: "",
      autoCompact: true,
    },
    threads: [
      {
        id: "main-chat",
        title: "Main chat",
        kind: "main",
        updatedAt: "New",
        messages: [],
      },
      {
        id: "ch-whatsapp",
        title: "WhatsApp",
        kind: "channel",
        channelType: "whatsapp",
        channelMeta: "Connect WhatsApp via Composio in Settings",
        sharedMemory: true,
        updatedAt: "Not connected",
        messages: [],
      },
    ],
    pendingApprovals: [],
    approvalsHistory: [],
    scheduledTasks: [],
    activityLog: [],
    emails: [],
    feedItems: [],
    ideas: [],
    goals: [],
    podcasts: [],
    spaces: [],
    documents: [],
    media: [],
  };
}

export function loadState(db: LocalDatabase = getDb()): OpenMuseState {
  initStore(db);
  const defaults = createInitialState();

  const companion = sectionGet<CompanionProfile>(db, "companion") || defaults.companion;
  const settings = sectionGet<RuntimeSettings>(db, "settings") || defaults.settings;

  const threads: ChatThread[] = db
    .all<{ id: string; title: string; kind: string; channel_type: string | null; channel_meta: string | null; shared_memory: number; updated_at: string }>(
      "SELECT * FROM threads ORDER BY sort_order ASC"
    )
    .map((t) => ({
      id: t.id,
      title: t.title,
      kind: t.kind as ChatThread["kind"],
      channelType: (t.channel_type as ChatThread["channelType"]) ?? undefined,
      channelMeta: t.channel_meta ?? undefined,
      sharedMemory: Boolean(t.shared_memory),
      updatedAt: t.updated_at,
      messages: db
        .all<{ id: string; role: string; content: string; timestamp: string; via_voice: number; tool_traces: string | null; approval_id: string | null }>(
          "SELECT * FROM messages WHERE thread_id = ? ORDER BY created_at ASC",
          [t.id]
        )
        .map(
          (m): ChatMessage => ({
            id: m.id,
            role: m.role as ChatMessage["role"],
            content: m.content,
            timestamp: m.timestamp,
            viaVoice: Boolean(m.via_voice),
            toolTraces: m.tool_traces ? (JSON.parse(m.tool_traces) as ChatMessage["toolTraces"]) : undefined,
            approvalId: m.approval_id ?? undefined,
          })
        ),
    }));

  if (threads.length === 0) {
    threads.push(...defaults.threads);
  }

  const pendingApprovals: PendingApproval[] = db
    .all<Record<string, unknown>>("SELECT * FROM approvals WHERE status = 'pending' ORDER BY created_at DESC")
    .map((a) => ({
      id: String(a.id),
      threadId: String(a.thread_id),
      toolName: String(a.tool_name),
      toolkit: String(a.toolkit),
      title: String(a.title),
      description: String(a.description),
      args: JSON.parse(String(a.args || "{}")) as Record<string, unknown>,
      status: "pending",
      createdAt: String(a.created_at),
    }));

  const approvalsHistory: ApprovalHistoryItem[] = db
    .all<Record<string, unknown>>("SELECT * FROM approvals_history ORDER BY created_at DESC LIMIT 100")
    .map((a) => ({
      id: String(a.id),
      toolkit: String(a.toolkit),
      title: String(a.title),
      description: String(a.description),
      policy: String(a.policy) as ApprovalHistoryItem["policy"],
      timeAgo: String(a.time_ago),
      toolName: (a.tool_name as string) ?? undefined,
      result: (a.result as string) ?? undefined,
    }));

  const scheduledTasks: ScheduledTask[] = db
    .all<Record<string, unknown>>("SELECT * FROM scheduled_tasks ORDER BY rowid ASC")
    .map((t) => ({
      id: String(t.id),
      title: String(t.title),
      nextRunLabel: formatNextRun(t.next_run_at as number | null),
      cadence: String(t.cadence) as ScheduledTask["cadence"],
      cronExpr: String(t.cron_expr),
      prompt: String(t.prompt),
      enabled: Boolean(t.enabled),
      lastRunAt: t.last_run_at ? new Date(Number(t.last_run_at)).toLocaleString() : undefined,
    }));

  const activityLog: ActivityLogItem[] = db
    .all<Record<string, unknown>>("SELECT * FROM activity_log ORDER BY created_at DESC LIMIT 100")
    .map((a) => ({
      id: String(a.id),
      title: String(a.title),
      summary: String(a.summary),
      timeLabel: String(a.time_label),
      status: String(a.status) as ActivityLogItem["status"],
    }));

  const emails: EmailMessage[] = db
    .all<Record<string, unknown>>("SELECT * FROM emails ORDER BY created_at DESC LIMIT 100")
    .map((e) => ({
      id: String(e.id),
      threadId: (e.thread_id as string) ?? undefined,
      from: String(e.from_addr),
      to: String(e.to_addr),
      subject: String(e.subject),
      snippet: String(e.snippet),
      body: String(e.body),
      dateLabel: String(e.date_label),
      direction: String(e.direction) as EmailMessage["direction"],
      verified: Boolean(e.verified),
    }));

  const feedItems: FeedItem[] = db
    .all<Record<string, unknown>>("SELECT * FROM feed_items ORDER BY created_at DESC LIMIT 100")
    .map((f) => ({
      id: String(f.id),
      icon: String(f.icon),
      title: String(f.title),
      timeAgo: String(f.time_ago),
      linkLabel: String(f.link_label),
      linkUrl: String(f.link_url),
      bodyAfterLink: String(f.body_after_link),
      codeSnippet: (f.code_snippet as string) ?? undefined,
      bodyAfterCode: (f.body_after_code as string) ?? undefined,
      previewImage: (f.preview_image as string) ?? undefined,
      liked: Boolean(f.liked),
    }));

  const ideas: IdeaItem[] = db
    .all<Record<string, unknown>>("SELECT * FROM ideas ORDER BY created_at DESC LIMIT 100")
    .map((d) => ({
      id: String(d.id),
      section: String(d.section) as IdeaItem["section"],
      icon: String(d.icon),
      title: String(d.title),
      description: String(d.description),
      linkedGoal: (d.linked_goal as string) ?? undefined,
      steps: JSON.parse(String(d.steps || "[]")) as string[],
      toolsRequired: JSON.parse(String(d.tools_required || "[]")) as string[],
      dismissed: Boolean(d.dismissed),
    }));

  const goals: GoalItem[] = db
    .all<Record<string, unknown>>("SELECT * FROM goals ORDER BY created_at DESC LIMIT 100")
    .map((g) => ({
      id: String(g.id),
      title: String(g.title),
      description: String(g.description),
      completed: Boolean(g.completed),
      updatedAt: String(g.updated_at),
    }));

  const podcasts: PodcastEpisode[] = db
    .all<Record<string, unknown>>("SELECT * FROM podcasts ORDER BY number DESC LIMIT 50")
    .map((p) => ({
      id: String(p.id),
      number: Number(p.number),
      title: String(p.title),
      description: String(p.description),
      durationLabel: String(p.duration_label),
      durationSeconds: Number(p.duration_seconds),
      coverImage: String(p.cover_image),
      audioUrl: (p.audio_path as string) ?? undefined,
      script: (p.script as string) ?? undefined,
      publishedAt: String(p.published_at),
    }));

  const spaces: SpaceItem[] = db
    .all<Record<string, unknown>>("SELECT * FROM spaces ORDER BY sort_order ASC")
    .map((s) => ({
      id: String(s.id),
      name: String(s.name),
      icon: String(s.icon),
      pinned: Boolean(s.pinned),
      badgeText: String(s.badge_text),
      badgeTone: String(s.badge_tone) as SpaceItem["badgeTone"],
      description: String(s.description),
      meta: String(s.meta),
      prompt: String(s.prompt),
      refreshSchedule: String(s.refresh_schedule),
      refreshedLabel: String(s.refreshed_label),
      kpis: JSON.parse(String(s.kpis || "[]")) as SpaceItem["kpis"],
      needsInput: JSON.parse(String(s.needs_input || "[]")) as SpaceItem["needsInput"],
      radar: JSON.parse(String(s.radar || "[]")) as SpaceItem["radar"],
    }));

  const documents: DocumentItem[] = db
    .all<Record<string, unknown>>("SELECT * FROM documents ORDER BY rowid DESC LIMIT 100")
    .map((d) => ({
      id: String(d.id),
      title: String(d.title),
      subtitle: String(d.subtitle),
      updatedAt: String(d.updated_at),
      content: String(d.content),
    }));

  const media: MediaAssetItem[] = db
    .all<Record<string, unknown>>("SELECT * FROM media ORDER BY created_at DESC LIMIT 100")
    .map((m) => ({
      id: String(m.id),
      kind: String(m.kind) as MediaAssetItem["kind"],
      title: String(m.title),
      subtitle: String(m.subtitle),
      badge: String(m.badge),
      src: String(m.src),
      shareUrl: (m.share_url as string) ?? undefined,
    }));

  return {
    companion: { ...defaults.companion, ...companion },
    settings: { ...defaults.settings, ...settings },
    threads,
    pendingApprovals,
    approvalsHistory,
    scheduledTasks,
    activityLog,
    emails,
    feedItems,
    ideas,
    goals,
    podcasts,
    spaces,
    documents,
    media,
  };
}

function formatNextRun(ts: number | null): string {
  if (!ts) return "Soon";
  const diff = ts - Date.now();
  if (diff <= 0) return "Due now";
  const mins = Math.round(diff / 60_000);
  if (mins < 60) return `in ${mins} min`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `in ${hrs} h`;
  return `in ${Math.round(hrs / 24)} d`;
}

export function saveState(state: OpenMuseState, db: LocalDatabase = getDb()): OpenMuseState {
  initStore(db);
  db.transaction(() => {
    sectionSet(db, "companion", state.companion);
    sectionSet(db, "settings", state.settings);

    // Threads + messages (upsert + prune rows for deleted threads)
    const seenThreadIds: string[] = [];
    state.threads.forEach((t, idx) => {
      seenThreadIds.push(t.id);
      db.run(
        "INSERT INTO threads(id,title,kind,channel_type,channel_meta,shared_memory,updated_at,sort_order) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET title=excluded.title, kind=excluded.kind, channel_type=excluded.channel_type, channel_meta=excluded.channel_meta, shared_memory=excluded.shared_memory, updated_at=excluded.updated_at, sort_order=excluded.sort_order",
        [t.id, t.title, t.kind, t.channelType ?? null, t.channelMeta ?? null, t.sharedMemory ? 1 : 0, t.updatedAt, idx]
      );
      t.messages.forEach((m, mi) => {
        db.run(
          "INSERT INTO messages(id,thread_id,role,content,timestamp,via_voice,tool_traces,approval_id,created_at) VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET content=excluded.content, timestamp=excluded.timestamp, via_voice=excluded.via_voice, tool_traces=excluded.tool_traces, approval_id=excluded.approval_id",
          [m.id, t.id, m.role, m.content, m.timestamp, m.viaVoice ? 1 : 0, m.toolTraces ? JSON.stringify(m.toolTraces) : null, m.approvalId ?? null, Date.now() - (t.messages.length - mi) * 1000]
        );
      });
    });
    const placeholders = seenThreadIds.map(() => "?").join(",");
    if (seenThreadIds.length > 0) {
      db.run(`DELETE FROM threads WHERE id NOT IN (${placeholders})`, seenThreadIds);
    } else {
      db.run("DELETE FROM threads");
    }

    // Pending approvals (only pending rows live here; finalized ones move to history)
    db.run("DELETE FROM approvals");
    for (const a of state.pendingApprovals) {
      db.run(
        "INSERT INTO approvals(id,thread_id,tool_name,toolkit,title,description,args,status,created_at,result) VALUES(?,?,?,?,?,?,?,?,?,?)",
        [a.id, a.threadId, a.toolName, a.toolkit, a.title, a.description, JSON.stringify(a.args ?? {}), a.status, a.createdAt, a.result ?? null]
      );
    }

    // History (keep newest 200)
    db.run("DELETE FROM approvals_history WHERE id NOT IN (SELECT id FROM approvals_history ORDER BY created_at DESC LIMIT 200)");
    for (const h of state.approvalsHistory.slice(0, 200)) {
      db.run(
        "INSERT INTO approvals_history(id,toolkit,title,description,policy,time_ago,tool_name,result,created_at) VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET policy=excluded.policy, result=excluded.result",
        [h.id, h.toolkit, h.title, h.description, h.policy, h.timeAgo, h.toolName ?? null, h.result ?? null, Date.now()]
      );
    }

    // Scheduled tasks
    db.run("DELETE FROM scheduled_tasks");
    for (const t of state.scheduledTasks) {
      db.run("INSERT INTO scheduled_tasks(id,title,cadence,cron_expr,prompt,enabled,next_run_at,last_run_at) VALUES(?,?,?,?,?,?,?,?)", [
        t.id,
        t.title,
        t.cadence,
        t.cronExpr,
        t.prompt,
        t.enabled ? 1 : 0,
        null,
        t.lastRunAt ? Date.now() : null,
      ]);
    }

    // Activity (bounded 200)
    for (const a of state.activityLog.slice(0, 200)) {
      db.run("INSERT INTO activity_log(id,title,summary,time_label,status,created_at) VALUES(?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING", [
        a.id,
        a.title,
        a.summary,
        a.timeLabel,
        a.status,
        Date.now(),
      ]);
    }
    db.run("DELETE FROM activity_log WHERE id NOT IN (SELECT id FROM activity_log ORDER BY created_at DESC LIMIT 200)");

    // Emails (bounded 200)
    for (const e of state.emails.slice(0, 200)) {
      db.run(
        "INSERT INTO emails(id,thread_id,from_addr,to_addr,subject,snippet,body,date_label,direction,verified,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING",
        [e.id, e.threadId ?? null, e.from, e.to, e.subject, e.snippet, e.body, e.dateLabel, e.direction, e.verified ? 1 : 0, Date.now()]
      );
    }
    db.run("DELETE FROM emails WHERE id NOT IN (SELECT id FROM emails ORDER BY created_at DESC LIMIT 200)");

    // Feed (bounded 100)
    for (const f of state.feedItems.slice(0, 100)) {
      db.run(
        "INSERT INTO feed_items(id,icon,title,time_ago,link_label,link_url,body_after_link,code_snippet,body_after_code,preview_image,liked,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET liked=excluded.liked",
        [f.id, f.icon, f.title, f.timeAgo, f.linkLabel, f.linkUrl, f.bodyAfterLink, f.codeSnippet ?? null, f.bodyAfterCode ?? null, f.previewImage ?? null, f.liked ? 1 : 0, Date.now()]
      );
    }
    db.run("DELETE FROM feed_items WHERE id NOT IN (SELECT id FROM feed_items ORDER BY created_at DESC LIMIT 100)");

    // Ideas
    db.run("DELETE FROM ideas");
    for (const d of state.ideas) {
      db.run("INSERT INTO ideas(id,section,icon,title,description,linked_goal,steps,tools_required,dismissed,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)", [
        d.id,
        d.section,
        d.icon,
        d.title,
        d.description,
        d.linkedGoal ?? null,
        JSON.stringify(d.steps ?? []),
        JSON.stringify(d.toolsRequired ?? []),
        d.dismissed ? 1 : 0,
        Date.now(),
      ]);
    }

    // Goals
    db.run("DELETE FROM goals");
    for (const g of state.goals) {
      db.run("INSERT INTO goals(id,title,description,completed,updated_at,created_at) VALUES(?,?,?,?,?,?)", [
        g.id,
        g.title,
        g.description,
        g.completed ? 1 : 0,
        g.updatedAt,
        Date.now(),
      ]);
    }

    // Podcasts
    db.run("DELETE FROM podcasts");
    for (const p of state.podcasts) {
      db.run("INSERT INTO podcasts(id,number,title,description,duration_label,duration_seconds,cover_image,audio_path,script,published_at) VALUES(?,?,?,?,?,?,?,?,?,?)", [
        p.id,
        p.number,
        p.title,
        p.description,
        p.durationLabel,
        p.durationSeconds,
        p.coverImage,
        p.audioUrl ?? null,
        p.script ?? null,
        p.publishedAt,
      ]);
    }

    // Spaces
    db.run("DELETE FROM spaces");
    state.spaces.forEach((s, i) => {
      db.run("INSERT INTO spaces(id,name,icon,pinned,badge_text,badge_tone,description,meta,prompt,refresh_schedule,refreshed_label,kpis,needs_input,radar,sort_order) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)", [
        s.id,
        s.name,
        s.icon,
        s.pinned ? 1 : 0,
        s.badgeText,
        s.badgeTone,
        s.description,
        s.meta,
        s.prompt,
        s.refreshSchedule,
        s.refreshedLabel,
        JSON.stringify(s.kpis ?? []),
        JSON.stringify(s.needsInput ?? []),
        JSON.stringify(s.radar ?? []),
        i,
      ]);
    });

    // Documents
    db.run("DELETE FROM documents");
    for (const d of state.documents) {
      db.run("INSERT INTO documents(id,title,subtitle,updated_at,content) VALUES(?,?,?,?,?)", [d.id, d.title, d.subtitle, d.updatedAt, d.content]);
    }

    // Media (bounded 300)
    for (const m of state.media.slice(0, 300)) {
      db.run("INSERT INTO media(id,kind,title,subtitle,badge,src,share_url,sha256,pinned,created_at,last_used_at) VALUES(?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING", [
        m.id,
        m.kind,
        m.title,
        m.subtitle,
        m.badge,
        m.src,
        m.shareUrl ?? null,
        null,
        0,
        Date.now(),
        Date.now(),
      ]);
    }
    db.run("DELETE FROM media WHERE id NOT IN (SELECT id FROM media ORDER BY created_at DESC LIMIT 300)");
  });
  return state;
}

export function updateState(updater: (state: OpenMuseState) => void, db: LocalDatabase = getDb()): OpenMuseState {
  const state = loadState(db);
  updater(state);
  return saveState(state, db);
}

/** Live integration summary consumed by the Settings UI. */
export function getIntegrationStatus(state: OpenMuseState, db: LocalDatabase = getDb()): IntegrationStatus {
  initStore(db);
  const providers = db.all<Record<string, unknown>>("SELECT * FROM providers ORDER BY created_at ASC").map((p) => ({
    id: String(p.id),
    kind: String(p.kind) as "api_key" | "subscription" | "local",
    name: String(p.name),
    baseUrl: String(p.base_url),
    defaultModel: (p.default_model as string) ?? undefined,
    keyRef: (p.key_ref as string) ?? undefined,
    createdAt: String(p.created_at),
  }));
  const models = db.all<Record<string, unknown>>("SELECT * FROM models ORDER BY is_free DESC, label ASC").map((m) => ({
    id: String(m.id),
    providerId: String(m.provider_id),
    modelId: String(m.model_id),
    label: String(m.label),
    contextLength: m.context_length ? Number(m.context_length) : undefined,
    pricing: m.pricing ? (JSON.parse(String(m.pricing)) as { prompt: number; completion: number }) : undefined,
    isFree: Boolean(m.is_free),
    source: String(m.source) as "live" | "lockfile" | "manual" | "local",
    fetchedAt: Number(m.fetched_at),
  }));
  const runtimes = db.all<Record<string, unknown>>("SELECT * FROM runtimes ORDER BY name ASC").map((r) => ({
    id: String(r.id),
    name: String(r.name),
    displayName: String(r.name),
    version: String(r.version),
    installed: String(r.status) === "installed",
    installPath: String(r.install_path),
    sha256: String(r.sha256),
    status: String(r.status) as "not_installed" | "downloading" | "verifying" | "installed" | "update_available" | "error",
    lastUsedAt: r.last_used_at ? Number(r.last_used_at) : undefined,
  }));
  const voicePacks = db.all<Record<string, unknown>>("SELECT * FROM voice_packs ORDER BY kind, name").map((v) => ({
    id: String(v.id),
    name: String(v.name),
    kind: String(v.kind) as "tts" | "stt",
    engine: String(v.engine),
    installed: String(v.status) === "installed",
    sizeBytes: Number(v.size_bytes || 0),
    status: String(v.status) as "not_installed" | "downloading" | "installed" | "error",
  }));

  const usage = getStorageUsage();
  const activeProvider = providers.find((p) => p.id === state.settings.llmProvider);
  const activeModel = models.find((m) => m.modelId === state.settings.llmModel);

  return {
    llm: {
      configured: Boolean(activeProvider && (activeProvider.kind !== "api_key" || activeProvider.keyRef)),
      provider: state.settings.llmProvider || "none",
      model: state.settings.llmModel || "none",
      baseUrl: activeProvider?.baseUrl || state.settings.customBaseUrl || "",
      kind: activeProvider?.kind || "api_key",
    },
    providers,
    models,
    subscription: { active: state.settings.activeSubscription, runtimes },
    localModels: [],
    composio: { configured: Boolean(process.env.COMPOSIO_API_KEY), entityId: state.settings.composioEntityId || "openmuse-user" },
    agentmail: { configured: Boolean(process.env.AGENTMAIL_API_KEY), inboxId: state.settings.agentMailInboxId || "" },
    voice: {
      ttsReady: voicePacks.some((p) => p.kind === "tts" && p.installed),
      sttReady: voicePacks.some((p) => p.kind === "stt" && p.installed),
      packs: voicePacks,
    },
    shell: {
      desktopReady: process.platform !== "android",
      mobileEnabled: state.settings.mobileShellEnabled,
      workspaceDir: getWorkspaceDir(),
    },
    mcp: { servers: [] },
    storage: {
      bytesUsed: usage.totalBytes,
      budgetBytes: (state.settings.storageBudgetMb || 300) * 1024 * 1024,
      blobs: usage.blobCount,
    },
  };
}

// --- Workspace files (SOUL.md / MEMORY.md / HEARTBEAT.md) -------------------
// These intentionally remain plain files (spec §5.3 durable MEMORY.md facts,
// spec §4.3 workspace layout Agents/<id> + Shared/). They live under the app
// data dir so the storage janitor sees the whole footprint.

const EXAMPLE_WORKSPACE_DIR = path.join(process.cwd(), "data", "workspace.example");

function writeFileSecureAtomic(filePath: string, content: string, mode = 0o600) {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, content, { encoding: "utf8", mode });
  try {
    fs.chmodSync(tmpPath, mode);
  } catch {
    /* Ignore on filesystems without POSIX chmod */
  }
  fs.renameSync(tmpPath, filePath);
}

export function getWorkspaceDir(): string {
  const dir = path.join(getAppDataDir(), "workspace");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function readWorkspaceFiles(): OpenClawWorkspaceFilesLike {
  const today = formatShortDate(new Date());
  const readOne = (filename: string, fallback: string) => {
    const p = path.join(getWorkspaceDir(), filename);
    if (!fs.existsSync(p)) {
      const examplePath = path.join(EXAMPLE_WORKSPACE_DIR, filename);
      const seed = fs.existsSync(examplePath) ? fs.readFileSync(examplePath, "utf8") : fallback;
      writeFileSecureAtomic(p, seed, 0o600);
      return { content: seed, date: today };
    }
    const stat = fs.statSync(p);
    return { content: fs.readFileSync(p, "utf8"), date: formatShortDate(stat.mtime) };
  };

  const soul = readOne("SOUL.md", "# SOUL.md\n\nCalm and steady personal companion.");
  const memory = readOne("MEMORY.md", "# MEMORY.md\n\n_No memories stored yet._");
  const heartbeat = readOne("HEARTBEAT.md", "# HEARTBEAT.md\n\n_No scheduled heartbeat rules yet._");

  return {
    soul: soul.content,
    soulUpdatedAt: soul.date,
    memory: memory.content,
    memoryUpdatedAt: memory.date,
    heartbeat: heartbeat.content,
    heartbeatUpdatedAt: heartbeat.date,
  };
}

interface OpenClawWorkspaceFilesLike {
  soul: string;
  soulUpdatedAt: string;
  memory: string;
  memoryUpdatedAt: string;
  heartbeat: string;
  heartbeatUpdatedAt: string;
}

export function writeWorkspaceFile(kind: "soul" | "memory" | "heartbeat", content: string): OpenClawWorkspaceFilesLike {
  const filename = kind === "soul" ? "SOUL.md" : kind === "memory" ? "MEMORY.md" : "HEARTBEAT.md";
  writeFileSecureAtomic(path.join(getWorkspaceDir(), filename), content, 0o600);
  return readWorkspaceFiles();
}

export function appendMemoryFact(fact: string): OpenClawWorkspaceFilesLike {
  const files = readWorkspaceFiles();
  const trimmed = fact.trim();
  if (!trimmed || files.memory.includes(trimmed)) return files;
  const stamp = new Date().toLocaleDateString("en-US", { month: "short", day: "numeric" });
  const updated = `${files.memory.trimEnd()}\n- **(${stamp})** ${trimmed}\n`;
  return writeWorkspaceFile("memory", updated);
}
