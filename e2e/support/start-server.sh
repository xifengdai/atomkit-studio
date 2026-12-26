#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT_DIR"

export DATABASE_URL="${E2E_DATABASE_URL:-file:/tmp/atomkit-playwright.db}"
export PORT="${E2E_PORT:-8899}"
export HOST=127.0.0.1
export NODE_ENV=production
export WEB_DIST_DIR="$ROOT_DIR/apps/web/dist"
export PUBLIC_BASE_URL="http://127.0.0.1:${PORT}"
export CORS_ORIGIN="http://127.0.0.1:${PORT}"
export MULTI_AGENT_MODE=deterministic
export AGENT_TURN_DELAY_MS=0
export AI_VERSION_SUMMARY=false
export RATE_LIMIT_MAX=10000
export LOG_LEVEL=warn
export ARK_API_KEY=''
export OPENAI_API_KEY=''
export ANTHROPIC_API_KEY=''

rm -f /tmp/atomkit-playwright.db /tmp/atomkit-playwright.db-shm /tmp/atomkit-playwright.db-wal
pnpm db:push

exec node apps/server/dist/main.js
