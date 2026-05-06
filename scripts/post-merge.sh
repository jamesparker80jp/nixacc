#!/bin/bash
set -e

echo "[post-merge] Installing workspace dependencies..."
pnpm install --frozen-lockfile

echo "[post-merge] Pushing workspace database schema..."
pnpm --filter db push

echo "[post-merge] Installing nixron dependencies..."
cd nixron && npm install --prefer-offline 2>/dev/null || npm install
cd ..

echo "[post-merge] Pushing nixron database schema..."
cd nixron && npm run db:push
cd ..

echo "[post-merge] Installing Playwright browser (background)..."
cd nixron && npx playwright install chromium 2>/dev/null &
cd ..

echo "[post-merge] Done."
