// ---------------------------------------------------------------------------
// OpenMomo local-first type system (post-migration).
// ---------------------------------------------------------------------------

export type NavView =
  | "chat"
  | "feed"
  | "ideas"
  | "goals"
  | "library"
  | "space"
  | "settings";

export type InspectorTab = "tasks" | "approvals" | "identity" | "inbox";

export type LibrarySection = "spaces" | "documents" | "images" | "videos" | "podcasts";

/** 3-way provider system (spec §3): api_key / subscription / local. */
export type LlmProviderKind = "api_key" | "subscription" | "local";

/** Provider record id (e.g. "openrouter", "gemini", "ollama", "claude-cli"). */
export type LlmProvider = string;

export interface ToolTrace {
  id: string;
  label: string;
  status: "running" | "done" | "error";
  detail?: string;
  durationMs?: number;
}

export interface PendingApproval {
  id: string;
  threadId: string;
  toolName: string;
  toolkit: string; // e.g. "notion" | "googledrive" | "agentmail" | "shell" | "slack" | "public_link" | "mcp"
  title: string;
  description: string;
  args: Record<string, unknown>;
  status: "pending" | "allowed_once" | "always_allowed" | "denied";
  createdAt: string;
  result?: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  timestamp: string;
  viaVoice?: boolean;
  toolTraces?: ToolTrace[];
  approvalId?: string;
}

export interface ChatThread {
  id: string;
  title: string;
  kind: "main" | "channel" | "side";
  channelType?: "whatsapp" | "slack" | "agentmail" | "momo";
  channelMeta?: string;
  sharedMemory?: boolean;
  updatedAt: string;
  messages: ChatMessage[];
}

export interface ScheduledTask {
  id: string;
  title: string;
  nextRunLabel: string;
  cadence: "Daily" | "Weekly" | "Hourly" | "Heartbeat";
  cronExpr: string;
  prompt: string;
  enabled: boolean;
  lastRunAt?: string;
}

export interface ActivityLogItem {
  id: string;
  title: string;
  summary: string;
  timeLabel: string;
  status: "completed" | "running" | "failed";
}

export interface ApprovalHistoryItem {
  id: string;
  toolkit: string;
  title: string;
  description: string;
  policy: "Always allowed" | "Allowed" | "Denied";
  timeAgo: string;
  toolName?: string;
  result?: string;
}

export interface EmailMessage {
  id: string;
  threadId?: string;
  from: string;
  to: string;
  subject: string;
  snippet: string;
  body: string;
  dateLabel: string;
  direction: "inbound" | "outbound";
  verified?: boolean;
}

export interface FeedItem {
  id: string;
  icon: string;
  title: string;
  timeAgo: string;
  linkLabel: string;
  linkUrl: string;
  bodyAfterLink: string;
  codeSnippet?: string;
  bodyAfterCode?: string;
  previewImage?: string;
  liked: boolean;
}

export interface IdeaItem {
  id: string;
  section: "main" | "shopping";
  icon: string;
  title: string;
  description: string;
  linkedGoal?: string;
  steps: string[];
  toolsRequired: string[];
  dismissed?: boolean;
}

export interface GoalItem {
  id: string;
  title: string;
  description: string;
  completed: boolean;
  updatedAt: string;
}

export interface PodcastEpisode {
  id: string;
  number: number;
  title: string;
  description: string;
  durationLabel: string;
  durationSeconds: number;
  coverImage: string;
  audioUrl?: string;
  script?: string;
  publishedAt: string;
}

export interface SpaceWidgetItem {
  id: string;
  title: string;
  subtitle: string;
  actionLabel: string;
  accent?: "blue" | "default";
}

export interface SpaceItem {
  id: string;
  name: string;
  icon: string;
  pinned: boolean;
  badgeText: string;
  badgeTone: "green" | "blue" | "neutral";
  description: string;
  meta: string;
  prompt: string;
  refreshSchedule: string;
  refreshedLabel: string;
  kpis: { label: string; value: string; note: string; accent?: "blue" | "green" | "default" }[];
  needsInput: SpaceWidgetItem[];
  radar: { title: string; subtitle: string; badge: string; tone: "blue" | "amber" | "muted" }[];
}

export interface DocumentItem {
  id: string;
  title: string;
  subtitle: string;
  updatedAt: string;
  content: string;
}

export interface MediaAssetItem {
  id: string;
  kind: "image" | "video";
  title: string;
  subtitle: string;
  badge: string;
  src: string;
  shareUrl?: string;
}

export interface CompanionProfile {
  name: string;
  vibe: string;
  emoji: string;
  avatarUrl: string;
  standingAvatarUrl: string;
  voiceId: string;
  voiceName: string;
  cohostVoiceId: string;
}

export interface OpenMomoWorkspaceFiles {
  soul: string;
  soulUpdatedAt: string;
  memory: string;
  memoryUpdatedAt: string;
  heartbeat: string;
  heartbeatUpdatedAt: string;
}

// --- Provider system (spec §3) ---------------------------------------------

export interface ProviderRecord {
  id: string;
  kind: LlmProviderKind;
  name: string;
  baseUrl: string;
  defaultModel?: string;
  /** Vault reference (never the raw key). */
  keyRef?: string;
  createdAt: string;
}

export interface ModelRecord {
  id: string;
  providerId: string;
  modelId: string;
  label: string;
  contextLength?: number;
  /** { prompt, completion } per-million-token prices; zeros → FREE tier. */
  pricing?: { prompt: number; completion: number };
  isFree: boolean;
  source: "live" | "lockfile" | "manual" | "local";
  fetchedAt: number;
}

export interface KeyDetection {
  providerId: string;
  providerName: string;
  kind: LlmProviderKind;
  baseUrl: string;
  confidence: "prefix" | "probe" | "unknown";
  modelsEndpoint?: string;
}

export interface RuntimeStatus {
  id: string;
  name: string;
  displayName: string;
  version: string;
  installed: boolean;
  installPath: string;
  sha256: string;
  status: "not_installed" | "downloading" | "verifying" | "installed" | "update_available" | "error";
  loggedIn?: boolean;
  freeTier?: boolean;
  lastUsedAt?: number;
  error?: string;
}

export interface LocalServerStatus {
  id: string;
  name: string;
  baseUrl: string;
  reachable: boolean;
  models: { id: string; name: string; sizeBytes?: number }[];
  kind: "ollama" | "lmstudio" | "llamacpp" | "custom";
}

export interface VoicePackStatus {
  id: string;
  name: string;
  kind: "tts" | "stt";
  engine: string;
  installed: boolean;
  sizeBytes: number;
  status: "not_installed" | "downloading" | "installed" | "error";
  error?: string;
}

export interface McpServerStatus {
  id: string;
  name: string;
  transport: "stdio" | "http";
  command: string;
  running: boolean;
  toolCount: number;
  isolated?: boolean;
  lastError?: string;
}

// --- Settings & state ------------------------------------------------------

export interface RuntimeSettings {
  /** Active chat provider record id (kind decides transport). */
  llmProvider: LlmProvider;
  llmModel: string;
  customBaseUrl: string;
  openmomoGatewayUrl: string;
  composioEntityId: string;
  composioAlwaysAllow: string[];
  agentMailInboxId: string;
  feedPrompt: string;
  feedSyncPodcast: boolean;
  invitesRemaining: number;
  /** Spec §4.3 — Android strict toggle-gated local file & shell access (OFF by default). */
  mobileShellEnabled: boolean;
  /** Spec §5 — hard storage budget in MB (soft 200, hard 300). */
  storageBudgetMb: number;
  /** Active subscription CLI runtime id (desktop) or OAuth session (android). */
  activeSubscription: string;
  /** Auto-compact conversation history when threads exceed thresholds (spec §5.3). */
  autoCompact: boolean;
}

export interface IntegrationStatus {
  llm: {
    configured: boolean;
    provider: string;
    model: string;
    baseUrl: string;
    kind: LlmProviderKind;
  };
  providers: ProviderRecord[];
  models: ModelRecord[];
  subscription: { active: string; runtimes: RuntimeStatus[] };
  localModels: LocalServerStatus[];
  composio: { configured: boolean; entityId: string };
  agentmail: { configured: boolean; inboxId: string };
  voice: { ttsReady: boolean; sttReady: boolean; packs: VoicePackStatus[] };
  shell: { desktopReady: boolean; mobileEnabled: boolean; workspaceDir: string };
  mcp: { servers: McpServerStatus[] };
  storage: { bytesUsed: number; budgetBytes: number; blobs: number };
}

export interface OpenMomoState {
  companion: CompanionProfile;
  settings: RuntimeSettings;
  threads: ChatThread[];
  pendingApprovals: PendingApproval[];
  approvalsHistory: ApprovalHistoryItem[];
  scheduledTasks: ScheduledTask[];
  activityLog: ActivityLogItem[];
  emails: EmailMessage[];
  feedItems: FeedItem[];
  ideas: IdeaItem[];
  goals: GoalItem[];
  podcasts: PodcastEpisode[];
  spaces: SpaceItem[];
  documents: DocumentItem[];
  media: MediaAssetItem[];
}
