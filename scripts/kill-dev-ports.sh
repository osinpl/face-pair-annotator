#!/usr/bin/env bash
# Free dev ports before starting server + Vite (avoids stale/broken instances on 5173).
set -euo pipefail
for port in 4000 5173; do
  pids=$(lsof -ti :"$port" 2>/dev/null || true)
  if [ -n "$pids" ]; then
    echo "[fpa] Zwalniam port $port (PID: $pids)"
    kill -9 $pids 2>/dev/null || true
  fi
done
