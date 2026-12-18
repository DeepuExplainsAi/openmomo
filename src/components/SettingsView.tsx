"use client";

import React, { useEffect, useRef, useState } from "react";
import type {
  IntegrationStatus,
  LocalServerStatus,
  ModelRecord,
  RuntimeSettings,
  RuntimeStatus,
  ScheduledTask,
  VoicePackStatus,
} from "@/lib/types";

type SettingsTab =
  | "models"
  | "subscription"
  | "local"
  | "voice"
  | "tools"
  | "agentmail"
  | "tasks"
  | "storage";

interface SettingsViewProps {
  settings: RuntimeSettings;
  integrations: IntegrationStatus;
  scheduledTasks: ScheduledTask[];
  onSaveSettings: (payload: {
    settings?: Partial<RuntimeSettings>;
    secrets?: Record<string, string>;
  }) => Promise<void>;
  onOpenWorkspaceEditor: (kind: "soul" | "memory" | "heartbeat") => void;
  onRunTask: (taskId: string) => Promise<void>;
}

export function SettingsView({
  settings,
  integrations,
  scheduledTasks,
  onSaveSettings,
  onOpenWorkspaceEditor,
  onRunTask,
}: SettingsViewProps) {
  const [tab, setTab] = useState<SettingsTab>("models");
  const [toast, setToast] = useState("");
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flash = (msg: string) => {
    setToast(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), 3200);
  };

  // --- Universal API Key Box (spec §3.2) ---
  const [apiKeyDraft, setApiKeyDraft] = useState("");
  const [detecting, setDetecting] = useState(false);
  const [detectionInfo, setDetectionInfo] = useState<{ providerName: string; models: string[] } | null>(null);
  const [providers, setProviders] = useState<(IntegrationStatus["providers"][number] & { configured?: boolean })[]>(integrations.providers);
  const [models, setModels] = useState<ModelRecord[]>(integrations.models);
  const [activeModel, setActiveModel] = useState(settings.llmModel);

  // --- Subscription runtimes (spec §3.1) ---
  const [runtimes, setRuntimes] = useState<RuntimeStatus[]>(integrations.subscription.runtimes);
  const [busyRuntime, setBusyRuntime] = useState("");
  const [pasteCode, setPasteCode] = useState("");
  const [pasteProvider, setPasteProvider] = useState("claude");

  // --- Local models (spec §3.3) ---
  const [localServers, setLocalServers] = useState<LocalServerStatus[]>([]);
  const [customLocalUrl, setCustomLocalUrl] = useState("http://127.0.0.1:8080");

  // --- Offline voice (spec §4.2) ---
  const [voicePacks, setVoicePacks] = useState<VoicePackStatus[]>(integrations.voice.packs);
  const [voiceEngines, setVoiceEngines] = useState<{ id: string; installed: boolean }[]>([]);
  const [ttsTestText, setTtsTestText] = useState("Hey — this is your OpenMomo companion, running fully offline on local ONNX voice.");

  // --- Tools (spec §2, §4.1, §4.3) ---
  const [mcpServers, setMcpServers] = useState<{ id: string; name: string; running: boolean; toolCount: number; isolated?: boolean; lastError?: string }[]>([]);
  const [mobileShell, setMobileShell] = useState(settings.mobileShellEnabled);
  const [composioKey, setComposioKey] = useState("");
  const [connectors, setConnectors] = useState<{ slug: string; name: string; description: string; connected: boolean; statusLabel: string }[]>([]);

  // --- Storage (spec §5) ---
  const [storageUsage, setStorageUsage] = useState<{ totalBytes: number; budgetBytes: number; softBudgetBytes: number; blobCount: number } | null>(null);
  const [budgetMb, setBudgetMb] = useState(settings.storageBudgetMb || 300);
  const [autoCompact, setAutoCompact] = useState(settings.autoCompact);

  // --- Tasks ---
  const [taskPrompt, setTaskPrompt] = useState("");
  const [taskTitle, setTaskTitle] = useState("");
  const [taskCadence, setTaskCadence] = useState("Daily");

  const refreshProviders = async () => {
    try {
      const res = await fetch("/api/providers");
      const data = await res.json();
      setProviders(data.providers || []);
      setModels(data.models || []);
    } catch {
      /* offline */
    }
  };

  const refreshVoice = async () => {
    try {
      const res = await fetch("/api/voice/packs");
      const data = await res.json();
      setVoicePacks(data.packs || []);
      setVoiceEngines(data.engines || []);
    } catch {
      /* ignore */
    }
  };

  const refreshLocal = async () => {
    try {
      const res = await fetch("/api/local-models");
      const data = await res.json();
      setLocalServers(data.servers || []);
    } catch {
      /* ignore */
    }
  };

  const refreshTools = async () => {
    try {
      const [mcpRes, compRes] = await Promise.all([fetch("/api/mcp"), fetch("/api/composio")]);
      const mcpData = await mcpRes.json();
      setMcpServers(mcpData.servers || []);
      const compData = await compRes.json();
      setConnectors(compData.connectors || []);
    } catch {
      /* ignore */
    }
  };

  const refreshStorage = async () => {
    try {
      const res = await fetch("/api/janitor");
      const data = await res.json();
      setStorageUsage(data.usage);
    } catch {
      /* ignore */
    }
  };

  useEffect(() => {
    refreshProviders();
    refreshVoice();
    refreshLocal();
    refreshTools();
    refreshStorage();
  }, []);

  // ---- Universal API Key Box handlers ----
  const handleDetectKey = async () => {
    if (!apiKeyDraft.trim()) return;
    setDetecting(true);
    try {
      const res = await fetch("/api/providers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "detect", apiKey: apiKeyDraft }),
      });
      const data = await res.json();
      if (data.ok) {
        setDetectionInfo({ providerName: data.detection?.providerName || "Detected", models: data.models || [] });
        flash(`Detected ${data.detection?.providerName || "provider"} · ${data.models?.length || 0} live models`);
      } else {
        setDetectionInfo(null);
        flash(data.error || "Could not detect provider for this key.");
      }
    } finally {
      setDetecting(false);
    }
  };

  const handleSaveKey = async () => {
    if (!apiKeyDraft.trim()) return;
    setDetecting(true);
    try {
      const res = await fetch("/api/providers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "save", apiKey: apiKeyDraft }),
      });
      const data = await res.json();
      if (data.ok) {
        // Spec §3.2: save → encrypt to vault → INSTANT auto-clear of the input box.
        setApiKeyDraft("");
        setDetectionInfo(null);
        if (data.provider?.id) {
          await onSaveSettings({ settings: { llmProvider: data.provider.id, llmModel: models[0]?.modelId || settings.llmModel } });
        }
        await refreshProviders();
        flash(`Key saved to encrypted vault · ${data.models?.length || 0} models added (FREE first) · input cleared`);
      } else {
        flash(data.error || "Save failed.");
      }
    } finally {
      setDetecting(false);
    }
  };

  const handleSelectModel = async (modelId: string, providerId: string) => {
    setActiveModel(modelId);
    await onSaveSettings({ settings: { llmModel: modelId, llmProvider: providerId } });
    flash("Active model updated.");
  };

  // ---- Runtime handlers ----
  const handleRuntimeAction = async (runtimeId: string, action: "install" | "login" | "remove" | "check_updates") => {
    setBusyRuntime(runtimeId);
    try {
      const res = await fetch("/api/runtimes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, runtimeId }),
      });
      const data = await res.json();
      if (data.runtime) setRuntimes((prev) => prev.map((r) => (r.id === runtimeId ? data.runtime : r)));
      else {
        const refresh = await fetch("/api/runtimes");
        const rd = await refresh.json();
        setRuntimes(rd.runtimes || []);
      }
      flash(data.detail || data.error || `Runtime ${action} complete.`);
    } finally {
      setBusyRuntime("");
    }
  };

  const handlePasteAuth = async () => {
    const res = await fetch("/api/runtimes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "exchange_code", providerId: pasteProvider, code: pasteCode }),
    });
    const data = await res.json();
    flash(data.message || data.error || "Code exchanged.");
    if (data.status === "authenticated") setPasteCode("");
  };

  // ---- Local models ----
  const handleConnectLocal = async (server: LocalServerStatus) => {
    const res = await fetch("/api/local-models", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "connect", providerId: server.id, baseUrl: server.baseUrl, name: server.name, model: server.models[0]?.id || "" }),
    });
    const data = await res.json();
    if (data.ok) {
      await onSaveSettings({ settings: { llmProvider: server.id, llmModel: server.models[0]?.id || "" } });
      await refreshProviders();
      flash(`${server.name} connected · ${data.models?.length || 0} local models (FREE).`);
    } else flash(data.error || "Connect failed.");
  };

  // ---- Voice ----
  const handleInstallPack = async (packId: string) => {
    flash("Downloading voice pack (verified with SHA-256 pin)...");
    const res = await fetch("/api/voice/packs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "install", packId }),
    });
    const data = await res.json();
    if (data.ok) flash("Voice pack installed — 100% offline TTS/STT ready.");
    else flash(data.error || "Voice pack download failed.");
    refreshVoice();
  };

  const handleDeletePack = async (packId: string) => {
    await fetch("/api/voice/packs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "delete", packId }),
    });
    flash("Voice pack deleted — storage reclaimed.");
    refreshVoice();
  };

  const handleInstallEngine = async (engine: string) => {
    flash(`Downloading ${engine} engine...`);
    const res = await fetch("/api/voice/packs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "install_engine", engine }),
    });
    const data = await res.json();
    flash(data.ok ? `${engine} engine installed.` : data.error || "Engine download failed.");
    refreshVoice();
  };

  const handleTestVoice = async () => {
    flash("Synthesizing offline (local ONNX)...");
    try {
      const res = await fetch("/api/voice/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: ttsTestText }),
      });
      if (res.ok) {
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const audio = new Audio(url);
        audio.onended = () => URL.revokeObjectURL(url);
        await audio.play();
        flash("Playing offline voice sample ✓");
      } else {
        const data = await res.json().catch(() => ({}));
        flash(data.error || "Download a voice pack first.");
      }
    } catch {
      flash("Voice playback failed.");
    }
  };

  // ---- Tools ----
  const handleMcp = async (serverId: string, action: "start" | "stop") => {
    flash(action === "start" ? "Starting MCP server (isolated temp profile)..." : "Stopping MCP server...");
    const res = await fetch("/api/mcp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, serverId }),
    });
    const data = await res.json();
    flash(data.ok ? `MCP ${action} complete.` : data.error || "MCP action failed.");
    refreshTools();
  };

  const handleSaveMobileShell = async (enabled: boolean) => {
    setMobileShell(enabled);
    await onSaveSettings({ settings: { mobileShellEnabled: enabled } });
    flash(enabled ? "Local File & Shell Access ENABLED — permissions will be requested on Android." : "Local File & Shell Access disabled (sandboxed).");
  };

  const handleSaveComposioKey = async () => {
    if (!composioKey.trim()) return;
    await onSaveSettings({ secrets: { COMPOSIO_API_KEY: composioKey } });
    setComposioKey("");
    flash("Composio key sealed in encrypted vault · input cleared.");
    refreshTools();
  };

  // ---- Storage ----
  const handleRunJanitor = async () => {
    flash("Running storage janitor sweep...");
    const res = await fetch("/api/janitor", { method: "POST" });
    const data = await res.json();
    if (data.report) {
      flash(`Sweep complete · freed ${(data.report.freedBytes / 1024 / 1024).toFixed(1)} MB · ${data.report.actions.length || 0} actions`);
    }
    refreshStorage();
  };

  const handleSaveStorage = async () => {
    await onSaveSettings({ settings: { storageBudgetMb: budgetMb, autoCompact } });
    flash("Storage budget & compaction settings saved.");
  };

  // ---- Tasks ----
  const handleCreateTask = async () => {
    if (!taskTitle.trim()) return;
    const res = await fetch("/api/tasks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "create", title: taskTitle, cadence: taskCadence, prompt: taskPrompt || taskTitle }),
    });
    if (res.ok) {
      flash("Scheduled task created — background cron daemon will run it.");
      setTaskTitle("");
      setTaskPrompt("");
    }
  };

  const navItems: { id: SettingsTab; label: string }[] = [
    { id: "models", label: "Models & API Keys" },
    { id: "subscription", label: "Subscription CLIs" },
    { id: "local", label: "Local Models" },
    { id: "voice", label: "Offline Voice" },
    { id: "tools", label: "Built-in Tools" },
    { id: "agentmail", label: "AgentMail Inbox" },
    { id: "tasks", label: `Scheduled Tasks (${scheduledTasks.length})` },
    { id: "storage", label: "Storage & Privacy" },
  ];

  const fmtMb = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(1)} MB`;

  return (
    <div className="flex h-full min-w-0 flex-1 flex-col bg-[#181819] md:flex-row">
      {/* Settings Sidebar — desktop 224px column; mobile horizontal tab strip */}
      <div className="flex w-full shrink-0 flex-row gap-1.5 overflow-x-auto border-b border-[#2B2B2D] px-3 py-2 md:h-full md:w-[224px] md:flex-col md:overflow-y-auto md:border-b-0 md:border-r md:px-3.5 md:pt-[22px]">
        <span className="hidden px-2.5 pb-3 text-[18px] font-semibold text-white md:block">Settings</span>
        {navItems.map((n) => (
          <button
            key={n.id}
            type="button"
            onClick={() => setTab(n.id)}
            className={`flex h-[36px] w-full shrink-0 items-center whitespace-nowrap rounded-[10px] px-2.5 text-left text-[14px] cursor-pointer ${
              tab === n.id ? "bg-[#262627] font-medium text-white" : "text-[#D4D4D8] hover:bg-[#222224]"
            }`}
          >
            {n.label}
          </button>
        ))}

        <div className="mt-4 hidden border-t border-[#2B2B2D] pt-4 md:block">
          <span className="px-2.5 text-[11px] font-semibold tracking-[0.06em] text-[#6E7176]">LOCAL WORKSPACE</span>
          <div className="mt-2 flex flex-col gap-1">
            {(["soul", "memory", "heartbeat"] as const).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => onOpenWorkspaceEditor(k)}
                className="flex h-[32px] items-center justify-between rounded-[8px] px-2.5 text-[13px] text-[#93969B] hover:bg-[#222224] hover:text-white cursor-pointer"
              >
                <span style={{ fontFamily: "var(--font-mono)" }}>{k.toUpperCase()}.md</span>
                <span className="text-[11px] text-[#4591F7]">Edit</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main Settings Canvas */}
      <div className="flex h-full min-w-0 flex-1 flex-col gap-6 overflow-y-auto px-4 py-5 md:px-12 md:py-8">
        {toast && (
          <div className="rounded-[12px] border border-[#50AE3D]/40 bg-[#1B2B1D] px-4 py-2.5 text-[13px] text-[#95E883]">{toast}</div>
        )}

        {/* Overview Runtime Bar */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="flex flex-col gap-1 rounded-[16px] border border-[#343436] bg-[#28292B] p-4">
            <span className="text-[12px] text-[#93969B]">Active Model</span>
            <span className="text-[15px] font-semibold text-white">{settings.llmModel || "None selected"}</span>
            <span
              className={`text-[11px] ${integrations.llm.configured ? "text-[#50AE3D]" : "text-[#E5AE2B]"}`}
              style={{ fontFamily: "var(--font-mono)" }}
            >
              {integrations.llm.configured ? `Live · ${integrations.llm.kind}` : "Paste an API key below · or pick a local model"}
            </span>
          </div>
          <div className="flex flex-col gap-1 rounded-[16px] border border-[#343436] bg-[#28292B] p-4">
            <span className="text-[12px] text-[#93969B]">Local Runtimes & Storage</span>
            <span className="text-[15px] font-semibold text-white">
              {runtimes.filter((r) => r.installed).length} CLI · {voicePacks.filter((p) => p.installed).length} voice
            </span>
            <span className="text-[11px] text-[#4591F7]" style={{ fontFamily: "var(--font-mono)" }}>
              {storageUsage ? `${fmtMb(storageUsage.totalBytes)} / ${fmtMb(storageUsage.budgetBytes)} budget` : "100% local-first"}
            </span>
          </div>
          <div className="flex flex-col gap-1 rounded-[16px] border border-[#343436] bg-[#28292B] p-4">
            <span className="text-[12px] text-[#93969B]">Integrations</span>
            <span className="text-[15px] font-semibold text-white">
              {[
                integrations.voice.ttsReady ? "Voice" : null,
                integrations.agentmail.configured ? "Mail" : null,
                integrations.composio.configured ? "Composio" : null,
                mcpServers.some((s) => s.running) ? "MCP" : null,
              ]
                .filter(Boolean)
                .join(" · ") || "Configure below"}
            </span>
            <span className="text-[11px] text-[#4591F7]" style={{ fontFamily: "var(--font-mono)" }}>
              Zero cloud dependency
            </span>
          </div>
        </div>

        {/* TAB: MODELS & API KEYS — Universal Auto-Detect Box (spec §3.2) */}
        {tab === "models" && (
          <div className="flex max-w-[820px] flex-col gap-5 rounded-[18px] border border-[#2B2B2D] bg-[#202123] p-6">
            <div>
              <h2 className="text-[20px] font-semibold text-white">Universal API Key Box</h2>
              <p className="mt-1 text-[13px] text-[#93969B]">
                Paste ANY provider API key — OpenRouter, Gemini, Groq, Anthropic, OpenAI, DeepSeek, xAI, Together, Fireworks or any
                OpenAI-compatible endpoint. We auto-detect the provider, fetch all live models, and sort FREE models first.
                One box replaces every per-provider form.
              </p>
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-[12px] font-medium text-[#93969B]">Paste API key (auto-detect)</span>
              <div className="flex gap-2">
                <input
                  type="password"
                  value={apiKeyDraft}
                  onChange={(e) => setApiKeyDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") void handleDetectKey();
                  }}
                  placeholder="sk-or-v1-…  ·  AIza…  ·  gsk_…  ·  sk-ant-…  ·  sk-…"
                  className="flex-1 rounded-[10px] border border-[#3C3D40] bg-[#1B1B1D] px-3 py-2.5 text-[13px] text-white outline-none focus:border-[#4591F7]"
                  style={{ fontFamily: "var(--font-mono)" }}
                />
                <button
                  type="button"
                  onClick={handleDetectKey}
                  disabled={detecting || !apiKeyDraft.trim()}
                  className="rounded-[10px] border border-[#3C3D40] bg-[#28292B] px-4 py-2.5 text-[13px] text-[#D4D4D8] hover:bg-[#343638] cursor-pointer disabled:opacity-40"
                >
                  {detecting ? "Probing /v1/models…" : "Auto-detect"}
                </button>
                <button
                  type="button"
                  onClick={handleSaveKey}
                  disabled={detecting || !apiKeyDraft.trim()}
                  className="rounded-[10px] bg-[#4591F7] px-4 py-2.5 text-[13px] font-medium text-white hover:bg-[#3B82E8] cursor-pointer disabled:opacity-40"
                >
                  Save & clear
                </button>
              </div>
              {detectionInfo && (
                <div className="rounded-[10px] border border-[#50AE3D]/30 bg-[#1B2B1D] px-3 py-2 text-[12px] text-[#95E883]">
                  {detectionInfo.providerName} detected · {detectionInfo.models.length} live models · FREE models will be pinned to the top
                </div>
              )}
              <p className="text-[11px] text-[#6E7176]">
                Keys are sealed with AES-256-GCM in the local vault (Android: Keystore). The input clears instantly on save.
              </p>
            </div>

            {/* Provider list */}
            <div className="flex flex-col gap-2">
              <span className="text-[12px] font-medium text-[#93969B]">Saved providers</span>
              {providers.length === 0 && <span className="text-[12px] text-[#6E7176]">No providers yet — paste a key above or connect a local model.</span>}
              {providers.map((p) => (
                <div key={p.id} className="flex items-center justify-between rounded-[10px] border border-[#2B2B2D] bg-[#1B1B1D] px-3 py-2">
                  <div>
                    <span className="text-[13px] text-white">{p.name}</span>
                    <span className="ml-2 text-[11px] text-[#6E7176]" style={{ fontFamily: "var(--font-mono)" }}>
                      {p.kind}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await fetch("/api/providers", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ action: "delete", providerId: p.id }),
                      });
                      refreshProviders();
                      flash("Provider removed.");
                    }}
                    className="rounded-[8px] border border-[#3C3D40] px-2.5 py-1 text-[11px] text-[#E5AE2B] hover:bg-[#343638] cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>

            {/* Live model picker — FREE first (spec §3.2) */}
            <div className="flex flex-col gap-2">
              <span className="text-[12px] font-medium text-[#93969B]">Model picker (FREE models first)</span>
              <div className="max-h-[260px] overflow-y-auto rounded-[10px] border border-[#2B2B2D]">
                {models.length === 0 && <div className="px-3 py-2 text-[12px] text-[#6E7176]">Models appear after you save a key or connect a local server.</div>}
                {models.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => handleSelectModel(m.modelId, m.providerId)}
                    className={`flex w-full items-center justify-between border-b border-[#2B2B2D] px-3 py-2 text-left cursor-pointer hover:bg-[#28292B] ${
                      activeModel === m.modelId ? "bg-[#262627]" : ""
                    }`}
                  >
                    <span className="truncate text-[13px] text-white">{m.label}</span>
                    <span className="flex items-center gap-2">
                      {m.isFree && (
                        <span className="rounded-full bg-[#1B2B1D] px-2 py-0.5 text-[10px] font-semibold text-[#95E883]">FREE</span>
                      )}
                      {m.contextLength ? (
                        <span className="text-[10px] text-[#6E7176]" style={{ fontFamily: "var(--font-mono)" }}>
                          {Math.round(m.contextLength / 1000)}k
                        </span>
                      ) : null}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB: SUBSCRIPTION CLIs (spec §3.1) */}
        {tab === "subscription" && (
          <div className="flex max-w-[820px] flex-col gap-5 rounded-[18px] border border-[#2B2B2D] bg-[#202123] p-6">
            <div>
              <h2 className="text-[20px] font-semibold text-white">Subscription Providers (Managed CLIs)</h2>
              <p className="mt-1 text-[13px] text-[#93969B]">
                Desktop: download official provider CLIs into the shared local runtime store (SHA-256 pinned, never touches your
                system PATH) and sign in with the provider&apos;s own browser login — your credentials never pass through this app.
                Android: use the code-paste flow below.
              </p>
            </div>

            <div className="flex flex-col gap-2">
              {runtimes.map((r) => (
                <div key={r.id} className="flex items-center justify-between rounded-[10px] border border-[#2B2B2D] bg-[#1B1B1D] px-3 py-2.5">
                  <div className="flex flex-col">
                    <span className="text-[13px] text-white">
                      {r.displayName}
                      {r.freeTier && <span className="ml-2 rounded-full bg-[#1B2B1D] px-2 py-0.5 text-[10px] font-semibold text-[#95E883]">Free models</span>}
                    </span>
                    <span className="text-[11px] text-[#6E7176]" style={{ fontFamily: "var(--font-mono)" }}>
                      {r.installed ? `installed · ${r.sha256.slice(0, 12) || "pinned"}…` : r.status}
                    </span>
                  </div>
                  <div className="flex gap-2">
                    {!r.installed ? (
                      <button
                        type="button"
                        onClick={() => handleRuntimeAction(r.id, "install")}
                        disabled={busyRuntime === r.id}
                        className="rounded-[8px] bg-[#4591F7] px-3 py-1.5 text-[12px] text-white hover:bg-[#3B82E8] cursor-pointer disabled:opacity-40"
                      >
                        {busyRuntime === r.id ? "Downloading…" : "Download"}
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => handleRuntimeAction(r.id, "login")}
                          className="rounded-[8px] border border-[#3C3D40] px-3 py-1.5 text-[12px] text-[#D4D4D8] hover:bg-[#343638] cursor-pointer"
                        >
                          Sign in
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRuntimeAction(r.id, "remove")}
                          className="rounded-[8px] border border-[#3C3D40] px-3 py-1.5 text-[12px] text-[#E5AE2B] hover:bg-[#343638] cursor-pointer"
                        >
                          Remove
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-col gap-2 rounded-[12px] border border-[#2B2B2D] bg-[#1B1B1D] p-4">
              <span className="text-[13px] font-medium text-white">Android / device-code paste flow</span>
              <p className="text-[12px] text-[#93969B]">
                Tap a provider login in the app, then paste the Authorization Code / Device Code here. Tokens are stored encrypted
                in the Android Keystore and streams run directly from the provider endpoint.
              </p>
              <div className="flex gap-2">
                <select
                  value={pasteProvider}
                  onChange={(e) => setPasteProvider(e.target.value)}
                  className="rounded-[10px] border border-[#3C3D40] bg-[#1B1B1D] px-3 py-2 text-[13px] text-white"
                >
                  <option value="claude">Claude</option>
                  <option value="codex">ChatGPT / Codex</option>
                  <option value="gemini">Gemini (Free)</option>
                  <option value="grok">Grok</option>
                  <option value="opencode">OpenCode (Free)</option>
                </select>
                <input
                  value={pasteCode}
                  onChange={(e) => setPasteCode(e.target.value)}
                  placeholder="Paste authorization / device code…"
                  className="flex-1 rounded-[10px] border border-[#3C3D40] bg-[#1B1B1D] px-3 py-2 text-[13px] text-white outline-none focus:border-[#4591F7]"
                  style={{ fontFamily: "var(--font-mono)" }}
                />
                <button
                  type="button"
                  onClick={handlePasteAuth}
                  disabled={!pasteCode.trim()}
                  className="rounded-[10px] bg-[#4591F7] px-4 py-2 text-[13px] text-white hover:bg-[#3B82E8] cursor-pointer disabled:opacity-40"
                >
                  Exchange code
                </button>
              </div>
            </div>
          </div>
        )}

        {/* TAB: LOCAL MODELS (spec §3.3) */}
        {tab === "local" && (
          <div className="flex max-w-[820px] flex-col gap-5 rounded-[18px] border border-[#2B2B2D] bg-[#202123] p-6">
            <div>
              <h2 className="text-[20px] font-semibold text-white">Local Models</h2>
              <p className="mt-1 text-[13px] text-[#93969B]">
                Auto-detected local OpenAI-compatible servers: Ollama (127.0.0.1:11434), LM Studio (127.0.0.1:1234), llama.cpp
                (127.0.0.1:8080). Local models are always FREE and fully offline.
              </p>
            </div>
            <button
              type="button"
              onClick={refreshLocal}
              className="w-fit rounded-[10px] border border-[#3C3D40] bg-[#28292B] px-4 py-2 text-[13px] text-[#D4D4D8] hover:bg-[#343638] cursor-pointer"
            >
              Re-scan local servers
            </button>
            <div className="flex flex-col gap-2">
              {localServers.map((s) => (
                <div key={s.id} className="rounded-[10px] border border-[#2B2B2D] bg-[#1B1B1D] px-3 py-2.5">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-[13px] text-white">{s.name}</span>
                      <span className={`ml-2 text-[11px] ${s.reachable ? "text-[#50AE3D]" : "text-[#6E7176]"}`} style={{ fontFamily: "var(--font-mono)" }}>
                        {s.reachable ? `${s.models.length} models · ${s.baseUrl}` : "not reachable"}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleConnectLocal(s)}
                      disabled={!s.reachable}
                      className="rounded-[8px] bg-[#4591F7] px-3 py-1.5 text-[12px] text-white hover:bg-[#3B82E8] cursor-pointer disabled:opacity-40"
                    >
                      Connect
                    </button>
                  </div>
                  {s.reachable && s.models.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {s.models.slice(0, 8).map((m) => (
                        <span key={m.id} className="rounded-full border border-[#2B2B2D] px-2 py-0.5 text-[10.5px] text-[#93969B]">
                          {m.name}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                value={customLocalUrl}
                onChange={(e) => setCustomLocalUrl(e.target.value)}
                className="flex-1 rounded-[10px] border border-[#3C3D40] bg-[#1B1B1D] px-3 py-2 text-[13px] text-white"
                style={{ fontFamily: "var(--font-mono)" }}
              />
              <button
                type="button"
                onClick={async () => {
                  const res = await fetch("/api/local-models", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ action: "probe", baseUrl: customLocalUrl }),
                  });
                  const data = await res.json();
                  flash(data.server?.reachable ? `Server reachable · ${data.server.models.length} models` : "Server not reachable.");
                }}
                className="rounded-[10px] border border-[#3C3D40] bg-[#28292B] px-4 py-2 text-[13px] text-[#D4D4D8] hover:bg-[#343638] cursor-pointer"
              >
                Probe custom server
              </button>
            </div>
            <div className="rounded-[12px] border border-[#E5AE2B]/30 bg-[#2B2416] px-4 py-3 text-[12px] text-[#E5AE2B]">
              Android: on-device GGUF models are supported with a RAM warning — recommended 8 GB+ RAM. Downloaded models can be
              deleted with one tap from Local Models to reclaim storage.
            </div>
          </div>
        )}

        {/* TAB: OFFLINE VOICE (spec §4.2) */}
        {tab === "voice" && (
          <div className="flex max-w-[820px] flex-col gap-5 rounded-[18px] border border-[#2B2B2D] bg-[#202123] p-6">
            <div>
              <h2 className="text-[20px] font-semibold text-white">Offline Voice Engine (ONNX)</h2>
              <p className="mt-1 text-[13px] text-[#93969B]">
                Downloadable quantized voice packs (~30–80 MB). Piper / Sherpa-ONNX TTS and Whisper / Sherpa STT run 100% offline —
                Voice Call PiP and Hold-to-Talk work with zero API cost. Every pack is SHA-256 verified.
              </p>
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-[12px] font-medium text-[#93969B]">Engines</span>
              <div className="flex gap-2">
                {voiceEngines.map((e) => (
                  <div key={e.id} className="flex items-center gap-2 rounded-[10px] border border-[#2B2B2D] bg-[#1B1B1D] px-3 py-2">
                    <span className="text-[13px] text-white">{e.id}</span>
                    <span className={`text-[11px] ${e.installed ? "text-[#50AE3D]" : "text-[#6E7176]"}`}>{e.installed ? "installed" : "not installed"}</span>
                    {!e.installed && (
                      <button
                        type="button"
                        onClick={() => handleInstallEngine(e.id)}
                        className="rounded-[8px] bg-[#4591F7] px-2.5 py-1 text-[11px] text-white hover:bg-[#3B82E8] cursor-pointer"
                      >
                        Download
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-[12px] font-medium text-[#93969B]">Voice packs</span>
              {voicePacks.map((p) => (
                <div key={p.id} className="flex items-center justify-between rounded-[10px] border border-[#2B2B2D] bg-[#1B1B1D] px-3 py-2.5">
                  <div>
                    <span className="text-[13px] text-white">{p.name}</span>
                    <span className="ml-2 text-[11px] text-[#6E7176]" style={{ fontFamily: "var(--font-mono)" }}>
                      {p.kind.toUpperCase()} · {p.engine} · {p.sizeBytes ? fmtMb(p.sizeBytes) : "~30–80 MB"}
                    </span>
                  </div>
                  {p.installed ? (
                    <button
                      type="button"
                      onClick={() => handleDeletePack(p.id)}
                      className="rounded-[8px] border border-[#3C3D40] px-3 py-1.5 text-[12px] text-[#E5AE2B] hover:bg-[#343638] cursor-pointer"
                    >
                      Delete
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleInstallPack(p.id)}
                      className="rounded-[8px] bg-[#4591F7] px-3 py-1.5 text-[12px] text-white hover:bg-[#3B82E8] cursor-pointer"
                    >
                      Download
                    </button>
                  )}
                </div>
              ))}
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-[12px] font-medium text-[#93969B]">Test offline TTS</span>
              <div className="flex gap-2">
                <input
                  value={ttsTestText}
                  onChange={(e) => setTtsTestText(e.target.value)}
                  className="flex-1 rounded-[10px] border border-[#3C3D40] bg-[#1B1B1D] px-3 py-2 text-[13px] text-white"
                />
                <button
                  type="button"
                  onClick={handleTestVoice}
                  className="rounded-[10px] bg-[#4591F7] px-4 py-2 text-[13px] text-white hover:bg-[#3B82E8] cursor-pointer"
                >
                  ▶ Play sample
                </button>
              </div>
            </div>
          </div>
        )}

        {/* TAB: BUILT-IN TOOLS (spec §2, §4.1, §4.3) */}
        {tab === "tools" && (
          <div className="flex max-w-[820px] flex-col gap-5 rounded-[18px] border border-[#2B2B2D] bg-[#202123] p-6">
            <div>
              <h2 className="text-[20px] font-semibold text-white">Built-in Tools & Permissions</h2>
              <p className="mt-1 text-[13px] text-[#93969B]">
                Chrome DevTools MCP, local shell & file engine, and external app connectors — all permission-gated with inline
                Approval Cards (Allow Once / Always Allow / Deny) stored in local SQLite.
              </p>
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-[12px] font-medium text-[#93969B]">MCP servers (stdio / local HTTP)</span>
              {mcpServers.map((s) => (
                <div key={s.id} className="flex items-center justify-between rounded-[10px] border border-[#2B2B2D] bg-[#1B1B1D] px-3 py-2.5">
                  <div>
                    <span className="text-[13px] text-white">{s.name}</span>
                    <span className="ml-2 text-[11px] text-[#6E7176]" style={{ fontFamily: "var(--font-mono)" }}>
                      {s.running ? `${s.toolCount} tools${s.isolated ? " · isolated" : ""}` : "stopped"}
                    </span>
                    {s.lastError && <div className="text-[11px] text-[#E5AE2B]">{s.lastError.slice(0, 80)}</div>}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleMcp(s.id, s.running ? "stop" : "start")}
                    className={`rounded-[8px] px-3 py-1.5 text-[12px] cursor-pointer ${
                      s.running ? "border border-[#3C3D40] text-[#E5AE2B] hover:bg-[#343638]" : "bg-[#4591F7] text-white hover:bg-[#3B82E8]"
                    }`}
                  >
                    {s.running ? "Stop" : "Start"}
                  </button>
                </div>
              ))}
              <p className="text-[11px] text-[#6E7176]">
                Chrome DevTools MCP launches with --isolated (temporary profile auto-deleted on close — no cache bloat). Use
                --autoConnect / --browserUrl to attach to a running browser for live DOM, console, network and performance work.
              </p>
            </div>

            <div className="flex items-center justify-between rounded-[12px] border border-[#2B2B2D] bg-[#1B1B1D] px-4 py-3">
              <div>
                <span className="text-[13px] text-white">Enable Local File &amp; Shell Access</span>
                <p className="mt-0.5 text-[11.5px] text-[#93969B]">
                  Android: OFF by default — the app stays strictly inside its private sandbox. Enabling requests storage permission
                  and unlocks the workspace shell (Agents/&lt;id&gt; + Shared/) with approval-gated destructive commands.
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleSaveMobileShell(!mobileShell)}
                className={`relative h-[26px] w-[46px] rounded-full transition-colors cursor-pointer ${
                  mobileShell ? "bg-[#50AE3D]" : "bg-[#3C3D40]"
                }`}
              >
                <span
                  className={`absolute top-[3px] h-5 w-5 rounded-full bg-white transition-all ${mobileShell ? "left-[23px]" : "left-[3px]"}`}
                />
              </button>
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-[12px] font-medium text-[#93969B]">Composio connectors (1,000+ apps)</span>
              <div className="flex gap-2">
                <input
                  type="password"
                  value={composioKey}
                  onChange={(e) => setComposioKey(e.target.value)}
                  placeholder="COMPOSIO_API_KEY"
                  className="flex-1 rounded-[10px] border border-[#3C3D40] bg-[#1B1B1D] px-3 py-2 text-[13px] text-white"
                  style={{ fontFamily: "var(--font-mono)" }}
                />
                <button
                  type="button"
                  onClick={handleSaveComposioKey}
                  disabled={!composioKey.trim()}
                  className="rounded-[10px] bg-[#4591F7] px-4 py-2 text-[13px] text-white hover:bg-[#3B82E8] cursor-pointer disabled:opacity-40"
                >
                  Save & clear
                </button>
              </div>
              <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                {connectors.map((c) => (
                  <div key={c.slug} className="flex items-center justify-between rounded-[10px] border border-[#2B2B2D] bg-[#1B1B1D] px-3 py-2">
                    <div>
                      <span className="text-[12.5px] text-white">{c.name}</span>
                      <div className="text-[10.5px] text-[#6E7176]">{c.description}</div>
                    </div>
                    <span className={`text-[11px] ${c.connected ? "text-[#50AE3D]" : "text-[#93969B]"}`}>{c.statusLabel}</span>
                  </div>
                ))}
              </div>
              <p className="text-[11px] text-[#6E7176]">
                OAuth flows land on the local callback page (http://127.0.0.1:&lt;port&gt;/api/composio/callback on desktop,
                app://composio/callback deep link on Android).
              </p>
            </div>
          </div>
        )}

        {/* TAB: AGENTMAIL */}
        {tab === "agentmail" && (
          <div className="flex max-w-[820px] flex-col gap-5 rounded-[18px] border border-[#2B2B2D] bg-[#202123] p-6">
            <div>
              <h2 className="text-[20px] font-semibold text-white">AgentMail Inbox</h2>
              <p className="mt-1 text-[13px] text-[#93969B]">
                Companion email inbox (agentmail.to). Outbound sends are gated by inline Approval Cards unless always allowed.
              </p>
            </div>
            <div className="flex flex-col gap-2">
              <span className="text-[12px] font-medium text-[#93969B]">Inbox ID</span>
              <input
                defaultValue={settings.agentMailInboxId}
                onBlur={(e) => void onSaveSettings({ settings: { agentMailInboxId: e.target.value } })}
                placeholder="inbox id"
                className="rounded-[10px] border border-[#3C3D40] bg-[#1B1B1D] px-3 py-2 text-[13px] text-white"
                style={{ fontFamily: "var(--font-mono)" }}
              />
              <span className={`text-[11px] ${integrations.agentmail.configured ? "text-[#50AE3D]" : "text-[#93969B]"}`}>
                {integrations.agentmail.configured ? "AGENTMAIL_API_KEY configured (vault)" : "Add AGENTMAIL_API_KEY via Settings secrets to enable live sending"}
              </span>
            </div>
          </div>
        )}

        {/* TAB: TASKS */}
        {tab === "tasks" && (
          <div className="flex max-w-[820px] flex-col gap-5 rounded-[18px] border border-[#2B2B2D] bg-[#202123] p-6">
            <div>
              <h2 className="text-[20px] font-semibold text-white">Scheduled Tasks & Heartbeat</h2>
              <p className="mt-1 text-[13px] text-[#93969B]">
                A real background cron daemon executes these locally (Hourly / Daily / Weekly / Heartbeat). HEARTBEAT.md rules
                (&quot;every 30 min: …&quot;) run the same way — fully automatic, no manual triggers.
              </p>
            </div>
            <div className="flex flex-col gap-2">
              <div className="flex gap-2">
                <input
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  placeholder="Task title"
                  className="flex-1 rounded-[10px] border border-[#3C3D40] bg-[#1B1B1D] px-3 py-2 text-[13px] text-white"
                />
                <select
                  value={taskCadence}
                  onChange={(e) => setTaskCadence(e.target.value)}
                  className="rounded-[10px] border border-[#3C3D40] bg-[#1B1B1D] px-3 py-2 text-[13px] text-white"
                >
                  <option>Hourly</option>
                  <option>Daily</option>
                  <option>Weekly</option>
                  <option>Heartbeat</option>
                </select>
                <button
                  type="button"
                  onClick={handleCreateTask}
                  disabled={!taskTitle.trim()}
                  className="rounded-[10px] bg-[#4591F7] px-4 py-2 text-[13px] text-white hover:bg-[#3B82E8] cursor-pointer disabled:opacity-40"
                >
                  Create
                </button>
              </div>
              <input
                value={taskPrompt}
                onChange={(e) => setTaskPrompt(e.target.value)}
                placeholder="What should the companion do on each run?"
                className="rounded-[10px] border border-[#3C3D40] bg-[#1B1B1D] px-3 py-2 text-[13px] text-white"
              />
            </div>
            <div className="flex flex-col gap-2">
              {scheduledTasks.map((t) => (
                <div key={t.id} className="flex items-center justify-between rounded-[10px] border border-[#2B2B2D] bg-[#1B1B1D] px-3 py-2.5">
                  <div>
                    <span className="text-[13px] text-white">{t.title}</span>
                    <div className="text-[11px] text-[#6E7176]" style={{ fontFamily: "var(--font-mono)" }}>
                      {t.cadence} · {t.cronExpr} · next {t.nextRunLabel}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRunTask(t.id)}
                    className="rounded-[8px] border border-[#3C3D40] px-3 py-1.5 text-[12px] text-[#D4D4D8] hover:bg-[#343638] cursor-pointer"
                  >
                    Run now
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB: STORAGE & PRIVACY (spec §5) */}
        {tab === "storage" && (
          <div className="flex max-w-[820px] flex-col gap-5 rounded-[18px] border border-[#2B2B2D] bg-[#202123] p-6">
            <div>
              <h2 className="text-[20px] font-semibold text-white">Ultra-Low Storage Engine</h2>
              <p className="mt-1 text-[13px] text-[#93969B]">
                SQLite WAL with hard growth discipline: soft cap 200 MB / hard cap 300 MB (excluding your downloaded voice packs &amp;
                models). The janitor sweeps on startup and every 24 hours — cache caps, log rotation, WAL checkpoints, media dedupe
                and WebP screenshot compression.
              </p>
            </div>

            {storageUsage && (
              <div className="flex flex-col gap-2 rounded-[12px] border border-[#2B2B2D] bg-[#1B1B1D] p-4">
                <div className="flex items-center justify-between text-[12px]">
                  <span className="text-[#93969B]">Current usage</span>
                  <span style={{ fontFamily: "var(--font-mono)" }} className="text-white">
                    {fmtMb(storageUsage.totalBytes)} / {fmtMb(storageUsage.budgetBytes)}
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-[#2B2B2D]">
                  <div
                    className={`h-full rounded-full ${storageUsage.totalBytes > storageUsage.softBudgetBytes ? "bg-[#E5AE2B]" : "bg-[#50AE3D]"}`}
                    style={{ width: `${Math.min(100, (storageUsage.totalBytes / storageUsage.budgetBytes) * 100)}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-[#6E7176]">
                  <span>Blob store: {storageUsage.blobCount} content-addressed objects</span>
                  <span>soft 200 MB · hard 300 MB</span>
                </div>
              </div>
            )}

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleRunJanitor}
                className="rounded-[10px] bg-[#4591F7] px-4 py-2 text-[13px] text-white hover:bg-[#3B82E8] cursor-pointer"
              >
                Run storage sweep now
              </button>
              <div className="flex items-center gap-2">
                <span className="text-[12px] text-[#93969B]">Budget (MB)</span>
                <input
                  type="number"
                  min={100}
                  max={2048}
                  value={budgetMb}
                  onChange={(e) => setBudgetMb(Number(e.target.value))}
                  className="w-[90px] rounded-[10px] border border-[#3C3D40] bg-[#1B1B1D] px-3 py-2 text-[13px] text-white"
                />
              </div>
              <button
                type="button"
                onClick={handleSaveStorage}
                className="rounded-[10px] border border-[#3C3D40] bg-[#28292B] px-4 py-2 text-[13px] text-[#D4D4D8] hover:bg-[#343638] cursor-pointer"
              >
                Save
              </button>
            </div>

            <label className="flex items-center gap-2.5 text-[13px] text-[#D4D4D8]">
              <input
                type="checkbox"
                checked={autoCompact}
                onChange={(e) => setAutoCompact(e.target.checked)}
                className="h-4 w-4 accent-[#4591F7]"
              />
              Auto-compact long conversation histories into summaries + MEMORY.md facts (bounded RAM & DB footprint)
            </label>
          </div>
        )}
      </div>
    </div>
  );
}
