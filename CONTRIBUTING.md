# Contributing to OpenMuse

OpenMuse is an early-stage, UI-first open-source prototype. **The UI shell and component architecture are the most complete part today; the agent runtime, connectors, voice loop, and persistence layer all need real engineering work.** Forks and pull requests are welcome.

## Where Contributions Help Most

1. **Real Persistence & Multi-Session Storage**
   - Replace the single-file JSON store (`src/lib/store.ts` -> `data/openmuse-state.json`) with SQLite, Postgres, or a proper event-sourced store with locking and migrations.
2. **Real-Time Streaming Chat & Tool Loops**
   - Convert `POST /api/chat` from single-shot request/response into SSE/WebSocket streaming with multi-step tool loops, cancellation, and resilient error recovery.
3. **Production OpenClaw + Orgo Orchestration**
   - Expose or tunnel the OpenClaw Gateway (`:18789`) safely from the Orgo VM, implement real cron/heartbeat scheduling (currently manual tick via `/api/tasks`), and add live terminal/desktop streaming.
4. **End-to-End Composio & AgentMail Flows**
   - Add real OAuth callback handling, inbound AgentMail webhooks/polling, and fine-grained per-action (rather than per-toolkit) approval policies.
5. **Voice Call & Podcast Polish**
   - Improve interruption handling (barge-in), VAD/silence detection, and accurate audio duration parsing in `VoiceCallPiP.tsx` and `LibraryView.tsx`.
6. **Original Visual Assets & Accessibility**
   - Replace placeholder icons/avatars with a cohesive original open-source illustration set (see `ASSETS_PROVENANCE.md`) and add keyboard navigation / ARIA landmarks.
7. **Automated Testing**
   - Add unit tests for `src/lib/security.ts`, API route integration tests, and Playwright UI smoke tests.

## Local Development Workflow

```bash
pnpm install
cp .env.example .env.local
pnpm dev
```

Before opening a PR:
- Run `pnpm test`, `pnpm typecheck`, and `pnpm build`.
- Never commit `.env.local`, `data/openmuse-state.json`, `data/workspace/*.md`, `data/podcasts/*.mp3`, or third-party copyrighted assets.
- Keep `src/middleware.ts` and `src/lib/security.ts` protections intact for any new `/api/*` routes.
