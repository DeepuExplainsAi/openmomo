# OpenMuse — Local-First Personal Companion OS

OpenMuse is a **100% local-first, zero-cloud personal companion OS**: a beautiful
paper-shader desktop + mobile workspace with AI chat, voice, scheduled tasks,
approval-gated tools, and durable memory — everything runs and stores **on your
own machine**.

> **Proprietary local-first build** — Desktop (Windows `.exe` / macOS `.dmg` /
> Linux `.AppImage`) + Android (`.apk`). Provider API keys are sealed into an
> encrypted local vault; conversation memory lives in a local SQLite database;
> voice, shell and file tools run on-device.

---

## ✨ Features

- **Unified Provider System (3-way)**
  - **Universal API Key Box** — paste any provider key (OpenAI, Anthropic, Groq,
    Google, OpenRouter, DeepSeek, Mistral, xAI, Together, Fireworks, custom
    OpenAI-compatible gateways); auto-detects the provider, probes the live model
    list, and seals the key into the **encrypted local vault**.
  - **Local models** — auto-detects Ollama / LM Studio / llama.cpp on loopback.
  - **Desktop Runtime subscriptions** — install/login/update native model runtimes
    (SHA-256-verified artifacts), Android paste-code exchange included.
  - Model picker always lists **FREE models first**.
- **Local Chat Engine** — streaming chat, structured JSON generation, workspace
  memory (SOUL / MEMORY / HEARTBEAT), cron-scheduled tasks with `run_in_background`.
- **Approval Cards** — tools can't touch data silently. Destructive shell commands,
  outbound messages and connector actions raise inline approval cards with
  *Deny / Allow once / Always allow* persisted policy.
- **Local shell + file engine** — workspace-scoped `Agents/<id>/` + `Shared/`
  layout; on Android strictly toggle-gated (OFF by default).
- **Offline ONNX voice** — Piper TTS + Whisper STT voice packs run locally
  (Sherpa-ONNX). No audio ever leaves the device.
- **Connectors** — Notion, Google Drive, Gmail, Slack, WhatsApp, GitHub, Calendar
  and more via Composio with a **local OAuth callback**; MCP tool support
  (chrome-devtools in `--isolated` mode) is optional and user-controlled.
- **Companion email** — AgentMail inbox for outbound messages with per-send approval.
- **Ultra-low storage** — SQLite (WAL) + content-addressed blob store + janitor +
  memory compaction; hard budget **200–300 MB**.
- **Beautiful local UI** — paper-shader feed, sidebar rail, feed, ideas, goals,
  local podcasts (generated offline as WAV), library, media bay and
  mobile-responsive layout with bottom navigation.

---

## 📦 Targets & one-click CI builds

GitHub Actions **manual build buttons** (Actions tab → *Run workflow*):

| Workflow | Output |
| --- | --- |
| `Build Desktop (manual)` → windows | `OpenMuse-Setup-<version>.exe` (NSIS) |
| `Build Desktop (manual)` → macos | `OpenMuse-<version>-<arch>.dmg` (x64 + arm64) |
| `Build Desktop (manual)` → linux | `OpenMuse-<version>.AppImage` |
| `Build Android APK (manual)` | `OpenMuse.apk` (installable) + `OpenMuse-release-unsigned.apk` |

`CI` runs typecheck → unit tests → production build → **E2E API tests** →
static export build → dependency audit on every push/PR.

---

## 🚀 Quick start (development)

```bash
# Node.js >= 22.22.3 (Node 24 recommended) + pnpm 9
pnpm install

pnpm dev            # http://127.0.0.1:3000 (loopback-only)

pnpm typecheck      # TypeScript
pnpm test           # unit tests (storage, providers, engine, security)
pnpm build          # production server build
pnpm test:e2e       # E2E API tests against the production build
```

Configure providers **inside the app**: *Settings → Models → Universal API Key
Box* (preferred) or copy `.env.example` → `.env.local` for headless setups.

### Desktop packaging (local)

```bash
pnpm dist:win       # Windows .exe
pnpm dist:mac       # macOS .dmg
pnpm dist:linux     # Linux .AppImage
# or: pnpm build:desktop --target <win|mac|linux>
```

### Android packaging (local)

Requires JDK 17 + Android SDK (`ANDROID_HOME`):

```bash
pnpm dist:android   # static export → cap sync → gradle assemble{Debug,Release}
```

The Android voice engine (Sherpa-ONNX native runtime) is downloaded and
**SHA-256-verified** during the Gradle build
(`android/app/voice-engine.gradle`, pin in `native-runtime.lock.json`); the
build fails if the pinned artifact cannot be verified.

---

## 🏗 Architecture

```
electron/main.cjs           Desktop shell: local Next.js server (standalone) + BrowserWindow
android/                    Capacitor project (SQLite / Keystore / Filesystem / voice plugin)
src/app/api/**              Local HTTP API (desktop server + tests)
src/core/storage/           SQLite engine (WAL, bounded WAL, janitor, compaction)
src/core/providers/         Vault (AES-256-GCM) · detect · catalog · local scan · runtimes
src/core/chat/              Prompt · AGENT_TOOLS · streaming engine · structured JSON
src/core/tools/             Workspace shell · approval policies · MCP client
src/core/scheduler/         Cron parser + heartbeat daemon
src/core/voice/             ONNX voice packs (Piper/Whisper via Sherpa-ONNX)
src/core/mobile/            In-process Android bridge + native adapters (zero-cloud)
tests/unit · tests/e2e      node:test suites (35 unit + 10 E2E)
.github/workflows/          CI + manual desktop/Android build buttons
```

**Data layout** (`~/.app-data` desktop / app-data dir on Android):
`openmuse.db` (SQLite), `vault.key` (0600, AES-256-GCM secrets), `workspace/`
(SOUL/MEMORY/HEARTBEAT + Agents/Shared), `blobs/` (content-addressed), `logs/`,
`runtimes/`, `voices/`, `media/`, `tmp/`.

**Security model** — server binds `127.0.0.1` only; cross-site/cross-origin API
requests are rejected by a constant-time-token middleware; secrets never leave
the encrypted vault; provider keys are used only against their own endpoints;
runtime/native artifacts are pin-verified; Android traffic is TLS-only with no
user-added CAs.

---

## 📄 License

Proprietary — see `LICENSE`.
