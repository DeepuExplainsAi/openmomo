#!/usr/bin/env bash
set -u

PROJECT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$PROJECT_DIR"

HOST="${OPENMUSE_HOST:-127.0.0.1}"
PORT="${OPENMUSE_PORT:-3000}"
PID_FILE="$PROJECT_DIR/.openmuse-server.pid"
LOG_FILE="$PROJECT_DIR/.openmuse-server.log"

umask 077
echo $$ > "$PID_FILE"

cleanup() {
  if [ -n "${CHILD_PID:-}" ]; then
    kill "$CHILD_PID" 2>/dev/null || true
  fi
  rm -f "$PID_FILE"
  exit 0
}
trap cleanup INT TERM

while true; do
  echo "[$(date -u +"%Y-%m-%dT%H:%M:%SZ")] Starting OpenMuse production server on ${HOST}:${PORT}..." >> "$LOG_FILE"
  pnpm exec next start --hostname "$HOST" --port "$PORT" >> "$LOG_FILE" 2>&1 &
  CHILD_PID=$!
  wait "$CHILD_PID"
  EXIT_CODE=$?
  echo "[$(date -u +"%Y-%m-%dT%H:%M:%SZ")] OpenMuse exited with code $EXIT_CODE — restarting in 1s..." >> "$LOG_FILE"
  sleep 1
done
