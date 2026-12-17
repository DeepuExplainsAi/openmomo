# Security Policy

## Scope & Default Threat Model

OpenMuse is designed for **local single-user use on `127.0.0.1:3000` by default**.

- All server scripts (`pnpm dev`, `pnpm start`, `scripts/keepalive-server.sh`) bind strictly to `127.0.0.1` unless explicitly overridden.
- `src/middleware.ts` enforces Host validation, blocks cross-site and cross-origin mutations, enforces `application/json` on JSON POST routes, and requires `OPENMUSE_API_TOKEN` whenever exposed on a non-loopback host.
- Destructive or external agent actions (`run_orgo_bash`, `send_agentmail`, and Composio actions) require explicit inline Approval Card sign-off unless marked Always Allowed.
- Runtime secrets (`.env.local`) and local user data (`data/openmuse-state.json`, `data/workspace/*.md`, `data/podcasts/*.mp3`) are gitignored and written with `0600` permissions.

## Do Not Deploy Publicly Without Hardening

OpenMuse does **not** yet include multi-user authentication, per-user tenant isolation, rate limiting, or an audit-grade sandbox. Do not expose an instance to the public internet without placing it behind an authenticated reverse proxy, setting a strong `OPENMUSE_API_TOKEN` and `OPENMUSE_ALLOWED_HOSTS`, and reviewing all connected Composio/Orgo permissions.

## Reporting a Vulnerability

Please do **not** open a public GitHub issue for security vulnerabilities. Report suspected vulnerabilities privately to the repository maintainer via GitHub Private Vulnerability Reporting (once enabled on the repository) with reproduction steps and impact details.
