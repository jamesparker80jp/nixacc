#!/bin/bash
# Start nixron directly on port 5000 — the main webview, no waiting.
echo "[start] Starting nixron on port 5000..."
cd nixron
export NODE_OPTIONS='--max-old-space-size=384'
export PORT=5000
exec npm run dev
