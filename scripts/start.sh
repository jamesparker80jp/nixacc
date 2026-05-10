#!/bin/bash
# Start nixron on port 5000 (main webview) and the artifact proxy on port 21923.
# The proxy starts in the background and waits for port 5000 on its own,
# so both ports are always up after a single workflow start — no dependency chain.

echo "[start] Launching artifact proxy in background (port 21923 -> 5000)..."
PORT=21923 node "$(dirname "$0")/artifact-proxy.cjs" &

echo "[start] Starting nixron on port 5000..."
cd nixron
export NODE_OPTIONS='--max-old-space-size=384'
export PORT=5000
exec npm run dev
