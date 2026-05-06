#!/usr/bin/env bash
set -e

echo ""
echo "╔══════════════════════════════════════════════════════════════╗"
echo "║              Nixron — First-Time Setup Script                ║"
echo "╚══════════════════════════════════════════════════════════════╝"
echo ""

cd "$(dirname "$0")/.."

echo "▶ Step 1: Installing Node.js dependencies..."
npm install
echo "  ✓ Dependencies installed"
echo ""

echo "▶ Step 2: Setting up database tables..."
npm run db:push
echo "  ✓ Database ready"
echo ""

echo "▶ Step 3: Installing Playwright browser (for web scraping)..."
npx playwright install chromium 2>&1 | tail -3
echo "  ✓ Playwright browser installed"
echo ""

echo "▶ Checking AI integration environment variables..."
MISSING=0
if [ -z "$AI_INTEGRATIONS_OPENAI_BASE_URL" ] || [ -z "$AI_INTEGRATIONS_OPENAI_API_KEY" ]; then
  echo "  ✗ OpenAI integration not set up (AI_INTEGRATIONS_OPENAI_* missing)"
  MISSING=1
else
  echo "  ✓ OpenAI integration is set"
fi

if [ -z "$AI_INTEGRATIONS_ANTHROPIC_BASE_URL" ] || [ -z "$AI_INTEGRATIONS_ANTHROPIC_API_KEY" ]; then
  echo "  ✗ Anthropic integration not set up (AI_INTEGRATIONS_ANTHROPIC_* missing)"
  MISSING=1
else
  echo "  ✓ Anthropic integration is set"
fi

if [ -z "$SESSION_SECRET" ]; then
  echo "  ✗ SESSION_SECRET is NOT set — add it in Secrets panel"
fi

echo ""
if [ "$MISSING" -eq 1 ]; then
  echo "╔══════════════════════════════════════════════════════════════╗"
  echo "║  ACTION REQUIRED: AI integrations need to be provisioned    ║"
  echo "╠══════════════════════════════════════════════════════════════╣"
  echo "║  Tell the Replit Agent:                                      ║"
  echo '║  "Run the AI integrations setup for this Nixron app"         ║'
  echo "║                                                               ║"
  echo "║  The agent will call setupReplitAIIntegrations() for both    ║"
  echo "║  OpenAI and Anthropic automatically.                         ║"
  echo "╚══════════════════════════════════════════════════════════════╝"
else
  echo "╔══════════════════════════════════════════════════════════════╗"
  echo "║  ✓ All checks passed — app is ready to start                ║"
  echo "╚══════════════════════════════════════════════════════════════╝"
fi
echo ""
