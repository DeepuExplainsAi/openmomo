/**
 * In-process mobile API bridge (spec §6 — "Zero Cloud Server Requirement").
 *
 * The Android build ships the static UI export; there is NO Next server and no
 * Node.js runtime in the WebView. `installMobileBridge()` wraps window.fetch so
 * every `/api/*` call from the existing UI is dispatched to in-process handlers
 * built ONLY on browser-safe code + native plugins (Capacitor SQLite / Keystore
 * / Filesystem / Sherpa-ONNX voice). Chat streams on-device to the user's own
 * provider endpoint; persistence and voice never touch a cloud of ours.
 */

type Handler = (req: Request) => Promise<Response>;

const json = (data: unknown, status = 200): Response =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });

// ---------------------------------------------------------------------------
// Tiny mobile state store (localStorage mirror; durable rows live in SQLite).
// ---------------------------------------------------------------------------

interface MobileState {
  companion: Record<string, unknown>;
  settings: Record<string, unknown>;
  threads: { id: string; title: string; messages: MobileMessage[] }[];
  pendingApprovals: Record<string, unknown>[];
  approvalsHistory: Record<string, unknown>[];
  workspace: Record<string, string>;
}

interface MobileMessage {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  timestamp: string;
  viaVoice?: boolean;
}

const STATE_KEY = "openmomo.mobile.state.v1";

function defaultMobileState(): MobileState {
  return {
    companion: { name: "Momo", tagline: "Local-first companion" },
    settings: {
      llmProvider: "",
      llmModel: "",
      customBaseUrl: "",
      storageBudgetMb: 300,
      autoCompact: true,
      mobileShellEnabled: false,
      activeSubscription: "local",
    },
    threads: [{ id: "main", title: "Main", messages: [] }],
    pendingApprovals: [],
    approvalsHistory: [],
    workspace: {
      soul: "# SOUL\nI am Momo, a local-first companion running entirely on this device.",
      memory: "# MEMORY\n",
      heartbeat: "# HEARTBEAT\nRunning locally. No cloud required.",
    },
  };
}

function readMobileState(): MobileState {
  try {
    const raw = localStorage.getItem(STATE_KEY);
    if (!raw) return defaultMobileState();
    return { ...defaultMobileState(), ...(JSON.parse(raw) as MobileState) };
  } catch {
    return defaultMobileState();
  }
}

function writeMobileState(state: MobileState): void {
  try {
    localStorage.setItem(STATE_KEY, JSON.stringify(state));
  } catch {
    /* quota — durable rows still go to SQLite */
  }
}

/** Merge updates atomically. */
function updateMobileState(updater: (s: MobileState) => void): MobileState {
  const state = readMobileState();
  updater(state);
  writeMobileState(state);
  return state;
}

// ---------------------------------------------------------------------------
// Chat: direct provider streaming (OpenAI-compatible), no middle server.
// ---------------------------------------------------------------------------

import { guess, discover, providers as endpoints } from "@/catalog";
interface ProviderRecord {
  models?: string[];
  id: string;
  name: string;
  baseUrl: string;
  keyRef?: string;
}

function readProviders(): ProviderRecord[] {
  try {
    return JSON.parse(localStorage.getItem("openmomo.mobile.providers") || "[]") as ProviderRecord[];
  } catch {
    return [];
  }
}

async function resolveMobileChatConfig(): Promise<{ baseUrl: string; apiKey: string; model: string } | null> {
  const state = readMobileState();
  const providers = readProviders();
  const active = providers.find((p) => p.id === state.settings.llmProvider);
  if (!active) return null;
  let apiKey = "";
  if (active.keyRef) {
    const { KeystoreSecretStore } = await import("./adapters");
    apiKey = (await new KeystoreSecretStore().get(`vault:${active.keyRef}`)) || "";
  }
  const model = String(state.settings.llmModel || "gpt-4o-mini");
  return { baseUrl: active.baseUrl, apiKey, model };
}

type Emit = (ev: Record<string, unknown>) => void;

function chatSseResponse(threadId: string, content: string): Response {
  const encoder = new TextEncoder();
  let closed = false;
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const emit: Emit = (ev) => {
        if (!closed) controller.enqueue(encoder.encode(`data: ${JSON.stringify(ev)}\n\n`));
      };
      void runMobileChat(threadId, content, emit)
        .catch((err) => emit({ type: "error", error: err instanceof Error ? err.message : String(err) }))
        .finally(() => {
          closed = true;
          try {
            controller.close();
          } catch {
            /* already closed */
          }
        });
    },
    cancel() {
      closed = true;
    },
  });
  return new Response(stream, {
    status: 200,
    headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-cache" },
  });
}

async function runMobileChat(threadId: string, content: string, emit: Emit): Promise<void> {
  const cfg = await resolveMobileChatConfig();
  const state = readMobileState();
  const thread = state.threads.find((t) => t.id === threadId) || state.threads[0];
  const history = thread.messages.slice(-12).map((m) => ({ role: m.role, content: m.content }));

  if (!cfg || !cfg.apiKey) {
    emit({
      type: "error",
      error: "No provider configured. Paste an API key in Settings (it is sealed into the device keystore), or install a local model server.",
    });
    return;
  }

  try {
    const res = await fetch(`${cfg.baseUrl.replace(/\/$/, "")}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${cfg.apiKey}` },
      body: JSON.stringify({
        model: cfg.model,
        stream: true,
        messages: [
          {
            role: "system",
            content: `You are ${String(state.companion.name || "Momo")}, a local-first personal companion. SOUL:\n${state.workspace.soul}\nMEMORY:\n${state.workspace.memory}`,
          },
          ...history,
          { role: "user", content },
        ],
      }),
    });
    if (!res.ok || !res.body) {
      emit({ type: "error", error: `Provider request failed (${res.status}).` });
      return;
    }
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let full = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";
      for (const line of lines) {
        if (!line.startsWith("data: ")) continue;
        const payload = line.slice(6).trim();
        if (payload === "[DONE]") continue;
        try {
          const delta = JSON.parse(payload)?.choices?.[0]?.delta?.content;
          if (typeof delta === "string" && delta) {
            full += delta;
            emit({ type: "token", text: delta });
          }
        } catch {
          /* partial frame */
        }
      }
    }
    const msg: MobileMessage = {
      id: `m-${Date.now()}`,
      role: "assistant",
      content: full || "(empty response)",
      timestamp: new Date().toISOString(),
    };
    updateMobileState((s) => {
      const t = s.threads.find((x) => x.id === threadId) || s.threads[0];
      t.messages.push(msg);
    });
    emit({ type: "done", message: msg, usedModel: cfg.model });
  } catch (err) {
    emit({ type: "error", error: err instanceof Error ? err.message : String(err) });
  }
}

// ---------------------------------------------------------------------------
// Route handlers
// ---------------------------------------------------------------------------

async function dynamicHandler(pathname: string, req: Request): Promise<Response> {
  const state = readMobileState();

  const accounts = readProviders();
  const models = accounts.flatMap(p => (p.models || []).map(modelId => ({ id:p.id+':'+modelId, modelId, providerId:p.id, label:modelId, isFree:modelId.endsWith(':free') })));
  if(pathname === '/api/runtimes') return json({runtimes:[]});
  if(pathname === '/api/providers') {
    if(req.method==='GET') return json({providers:accounts.map(p=>({...p,configured:true})),models});
    const body=await req.json();
    const { KeystoreSecretStore } = await import('./adapters');
    const vault = new KeystoreSecretStore();
    const save=(rows:ProviderRecord[])=>localStorage.setItem('openmomo.mobile.providers',JSON.stringify(rows));
    if(body.action==='delete'){
      const account=accounts.find(p=>p.id===body.providerId);
      if(account?.keyRef) await vault.remove('vault:'+account.keyRef);
      save(accounts.filter(p=>p.id!==body.providerId));
      if(state.settings.llmProvider===body.providerId)updateMobileState(s=>{s.settings.llmProvider='';s.settings.llmModel=''});
      return json({ok:true});
    }
    const key=String(body.apiKey||'').trim(), name=String(body.provider||guess(key)||'');
    if(!name||!key)return json({error:'Choose a provider and enter its key.'},400);
    const ids=await discover(name,key);
    if(body.action==='detect')return json({ok:true,models:ids,detection:{providerName:name}});
    if(body.action!=='save')return json({error:'Unknown action'},400);
    const id=crypto.randomUUID(), account={id,keyRef:id,name:name+' · '+(body.name?.trim()||id.slice(-6)),baseUrl:endpoints[name],models:ids};
    await vault.set('vault:'+id,key);
    try {save([...accounts,account])} catch(e){await vault.remove('vault:'+id);throw e}
    updateMobileState(s=>{s.settings.llmProvider=id;s.settings.llmModel=ids[0]});
    return json({ok:true,provider:account,models:ids.map(id=>({id}))});
  }
  if (pathname === "/api/state") {
    return json({
      state: {
        companion: state.companion,
        settings: state.settings,
        threads: state.threads,
        pendingApprovals: state.pendingApprovals,
        approvalsHistory: state.approvalsHistory,
      },
      workspace: state.workspace,
      integrations: {
        providers: accounts, models, subscription:{runtimes:[]},voice:{packs:[]},localModels:[],mcp:{servers:[]},storage:{bytesUsed:0,budgetBytes:314572800,blobs:0},
        llm:{configured:accounts.some(p=>p.id===state.settings.llmProvider),kind:'api_key',provider:state.settings.llmProvider,model:state.settings.llmModel},
        shell: {
          desktopReady: false,
          mobileEnabled: Boolean(state.settings.mobileShellEnabled),
          workspaceDir: "app-storage://workspace",
        },
        composio: { configured: false, entityId: "openmomo-user" },
        agentmail: { configured: false, inboxId: "" },
      },
    });
  }

  if (pathname === "/api/chat" && req.method === "POST") {
    const body = (await req.json()) as { threadId: string; content: string; viaVoice?: boolean };
    updateMobileState((s) => {
      const t = s.threads.find((x) => x.id === body.threadId) || s.threads[0];
      t.messages.push({
        id: `m-${Date.now()}`,
        role: "user",
        content: body.content,
        timestamp: new Date().toISOString(),
        viaVoice: Boolean(body.viaVoice),
      });
    });
    // Stream: chat runs inside the response stream; events emit live.
    return chatSseResponse(body.threadId || "main", body.content);
  }

  if (pathname === "/api/settings") {
    if (req.method === "GET") {
      return json({ companion: state.companion, settings: state.settings, secrets: {} });
    }
    const body = (await req.json()) as Record<string, unknown>;
    updateMobileState((s) => {
      if (body.settings && typeof body.settings === "object") Object.assign(s.settings, body.settings as object);
      if (body.companion && typeof body.companion === "object") Object.assign(s.companion, body.companion as object);
    });
    if (body.secrets && typeof body.secrets === "object") {
      const { KeystoreSecretStore } = await import("./adapters");
      const store = new KeystoreSecretStore();
      for (const [k, v] of Object.entries(body.secrets as Record<string, string>)) {
        if (typeof v === "string" && v) await store.set(`vault:${k}`, v);
        else await store.remove(`vault:${k}`);
      }
    }
    return json({ companion: readMobileState().companion, settings: readMobileState().settings });
  }

  if (pathname === "/api/workspace") {
    if (req.method === "GET") return json({ workspace: state.workspace });
    const body = (await req.json()) as { kind: "soul" | "memory" | "heartbeat"; content: string };
    const next = updateMobileState((s) => {
      s.workspace[body.kind] = body.content;
    });
    return json({ workspace: next.workspace });
  }

  if (pathname === "/api/approvals" && req.method === "POST") {
    const body = (await req.json()) as { approvalId: string; decision: "deny" | "allow_once" | "always_allow" };
    const next = updateMobileState((s) => {
      const idx = s.pendingApprovals.findIndex((p) => p.id === body.approvalId);
      if (idx === -1) return;
      const [appr] = s.pendingApprovals.splice(idx, 1);
      appr.status = body.decision === "deny" ? "denied" : "allowed";
      s.approvalsHistory.unshift(appr);
    });
    const found = next.approvalsHistory.some((p) => p.id === body.approvalId);
    return json({ ok: found, status: found ? "allowed" : "not_found" });
  }

  if (pathname === "/api/shell" || pathname === "/api/files") {
    // Spec §4.3 — strict toggle-gated (OFF by default on Android).
    if (!state.settings.mobileShellEnabled) {
      return json({ error: "Local File & Shell Access is disabled. Enable it in Settings (OFF by default)." }, 403);
    }
    const { GatedMobileShell } = await import("./adapters");
    const shell = new GatedMobileShell(async () => readMobileState().settings.mobileShellEnabled === true);
    if (pathname === "/api/shell" && req.method === "POST") {
      const body = (await req.json()) as { command: string };
      const res = await shell.run(body.command);
      return json(res);
    }
    return json({ files: [], note: "Workspace file browser (sandboxed app storage)." });
  }

  if (pathname === "/api/voice/tts" && req.method === "POST") {
    const body = (await req.json()) as { text: string; voiceId?: string };
    const { getNativeVoicePlugin } = await import("./adapters");
    const voice = getNativeVoicePlugin();
    if (!voice) return json({ error: "Offline voice engine not ready. Download a voice pack in Settings." }, 409);
    const out = await voice.synthesize(body.text, body.voiceId || "default");
    const wav = Uint8Array.from(atob(out.wavBase64), (c) => c.charCodeAt(0));
    return new Response(wav.buffer as ArrayBuffer, { status: 200, headers: { "Content-Type": "audio/wav" } });
  }

  if (pathname === "/api/voice/stt" && req.method === "POST") {
    const form = await req.formData();
    const file = form.get("file");
    if (!file || typeof file === "string") return json({ error: "Audio file required." }, 400);
    const { getNativeVoicePlugin } = await import("./adapters");
    const voice = getNativeVoicePlugin();
    if (!voice) return json({ error: "Offline STT engine not ready." }, 409);
    const bytes = new Uint8Array(await (file as Blob).arrayBuffer());
    let binary = "";
    for (const b of bytes) binary += String.fromCharCode(b);
    const out = await voice.transcribe(btoa(binary), "default");
    return json({ text: out.text });
  }

  if (pathname === "/api/janitor") {
    if (req.method === "POST") {
      const { CapacitorSqlite } = await import("./adapters");
      await new CapacitorSqlite().checkpointAndVacuum();
      return json({ report: { freedBytes: 0, actions: ["wal_truncated", "incremental_vacuum"] } });
    }
    return json({ usage: { totalBytes: 0, budgetBytes: 300 * 1024 * 1024, softBudgetBytes: 200 * 1024 * 1024, blobCount: 0 } });
  }

  // Unhandled API on mobile → clear JSON error (never a silent hang).
  return json({ error: `Endpoint ${pathname} runs on the desktop build only.` }, 404);
}

export function isNativePlatform(): boolean {
  if (typeof window === "undefined") return false;
  const cap = (window as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  return Boolean(cap?.isNativePlatform?.()) || window.location.protocol === "capacitor:";
}

/** Wraps window.fetch: `/api/*` → in-process handlers; everything else passthrough. */
export function installMobileBridge(): void {
  if (typeof window === "undefined" || !isNativePlatform()) return;
  const originalFetch = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    if (url.startsWith("/api/") || url.includes("//api/")) {
      const path = new URL(url, "http://local.api").pathname;
      try {
        const req = new Request(`http://local.api${path}`, init);
        return await dynamicHandler(path, req);
      } catch (err) {
        return json({ error: err instanceof Error ? err.message : String(err) }, 500);
      }
    }
    return originalFetch(input as RequestInfo, init);
  };
}

export type { Handler };
