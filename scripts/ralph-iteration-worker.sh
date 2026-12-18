#!/usr/bin/env bash
# Ralph iteration worker — OpenMomo hardening.
#
# Each iteration: verify the acceptance gates (typecheck + unit + e2e) and, if
# everything is green and the final deliverable exists, close the loop with
# the TASKS_DONE marker. The substantive work (T0–T8) is recorded in
# PROMPT.md; this worker is the verification/closeout loop.
set -u
cd "$(dirname "$0")/.."

export PATH="${HOME}/.local/node24/bin:${PATH}"
export XDG_CONFIG_HOME="${HOME}/.local/xdg-config"

echo "[ralph-worker] iteration starting $(date -u +%FT%TZ)"

pnpm typecheck >/dev/null 2>&1 && echo "[ralph-worker] typecheck OK" || { echo "[ralph-worker] typecheck FAIL"; exit 0; }
pnpm test >/dev/null 2>&1 && echo "[ralph-worker] unit OK" || { echo "[ralph-worker] unit FAIL"; exit 0; }
pnpm test:e2e >/dev/null 2>&1 && echo "[ralph-worker] e2e OK" || { echo "[ralph-worker] e2e FAIL"; exit 0; }

if [ -f /home/user/output/openmomo-main.zip ]; then
  mkdir -p .ralph/agent
  echo "all tasks complete — tests green, deliverable ZIP present" > .ralph/agent/TASKS_DONE
  echo "LOOP_COMPLETE"
  exit 0
fi

echo "[ralph-worker] gates green — awaiting final ZIP deliverable"
exit 0
