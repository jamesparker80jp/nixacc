# Workspace

## Overview

pnpm workspace monorepo using TypeScript. Each package manages its own dependencies.

The main application is **Nixron** — an AI tools directory website running at the root path (port 21923).

## Nixron App (Main Application)

Located in `nixron/` — a standalone Express + React (Vite) application.

### Stack

- **Runtime**: Node.js 20
- **Backend**: Express 5 + TypeScript (tsx)
- **Frontend**: React 18 + Vite + Tailwind CSS
- **Database**: PostgreSQL + Drizzle ORM (schema in `nixron/shared/schema.ts`)
- **AI**: Anthropic Claude (tool generation, translations) + OpenAI (tool generation)
- **Auth**: express-session with connect-pg-simple session store
- **Scraping**: Playwright (browser automation)

### Running

Only **one workflow** needs to run:

1. **"Start application"** (`bash scripts/start.sh`) — starts BOTH services:
   - Nixron app directly on **port 5000** (main webview, external port 80)
   - Artifact proxy in background on **port 21923** (canvas iframe, external port 3000)

`scripts/start.sh` launches `scripts/artifact-proxy.cjs` as a background process first (it self-polls for port 5000), then `exec`s nixron. Both ports are open within ~10 seconds of startup.

**CRITICAL — do not break this setup:**
- nixron runs on **port 5000**, not 21923
- `scripts/start.sh` must always `export PORT=5000` (no background proxy — port 21923 is owned exclusively by the artifact workflow)
- `scripts/artifact-proxy.cjs` **binds port 21923 immediately at startup** (serves 503 until target is ready), then polls for port 5000. This lets the platform's port-validation check pass instantly.
- `.replit` must always have **both** port mappings — **losing the 21923 entry causes `restart_workflow` to always fail with "DIDNT_OPEN_A_PORT"** even when the proxy is running:
  ```toml
  [[ports]]
  localPort = 5000
  externalPort = 80

  [[ports]]
  localPort = 21923
  externalPort = 3000
  ```
- If you call `verifyAndReplaceDotReplit` for any reason, you MUST include both `[[ports]]` entries above or the artifact workflow will permanently fail.
- `lsof` and `fuser` are NOT available in this environment. Port cleanup uses `/proc/net/tcp` + `/proc/<pid>/fd/` symlinks (pure Node.js, in `artifact-proxy.cjs`).

**Why this design:** The old setup had a chain (artifact waited for api-server, api-server waited for nixron) that could hang for 30+ minutes. The new design makes nixron start immediately and independently on port 5000, with a lightweight proxy on port 21923 that starts serving instantly.

### Structure

```
nixron/
├── client/src/          # React frontend
│   ├── pages/           # Routes (home, tool detail, admin/*)
│   ├── components/      # UI components
│   └── hooks/           # Custom hooks
├── server/              # Express backend
│   ├── index.ts         # Entry point
│   ├── routes.ts        # API routes
│   ├── storage.ts       # Database operations
│   ├── seed.ts          # DB seeding (19 categories)
│   ├── ai-tool-generator.ts  # AI tool generation
│   └── translator.ts    # AI translation
└── shared/
    └── schema.ts        # Drizzle ORM schema (tools, categories, tag_categories, upvotes)
```

### Environment Variables

All required secrets are configured:
- `DATABASE_URL` — PostgreSQL connection string
- `SESSION_SECRET` — Express session signing key (if configured)
- `AI_INTEGRATIONS_OPENAI_BASE_URL` + `AI_INTEGRATIONS_OPENAI_API_KEY` — OpenAI via Replit AI Integrations
- `AI_INTEGRATIONS_ANTHROPIC_BASE_URL` + `AI_INTEGRATIONS_ANTHROPIC_API_KEY` — Anthropic via Replit AI Integrations

### Optional (feature-specific)

- `SERANKING_API_KEY` — SE Ranking keyword volume tracking (Admin > SEO)
- `GOOGLE_SERVICE_ACCOUNT_KEY` — Google Indexing API (Admin > Indexing)
- `WEBSHARE_PROXY_*` — Proxy credentials for web scraping

### Database

Run schema push from nixron folder:
```bash
cd nixron && node_modules/.bin/drizzle-kit push
```

### Category Ordering

Categories have a `sortOrder` column (integer) that controls their display order everywhere (homepage, categories page, admin). The admin categories page (`/admin/categories`) supports drag-and-drop reordering via `@dnd-kit/sortable`. Reorder is persisted via `PUT /api/admin/categories/reorder` with `{ orderedIds: number[] }`. New categories automatically get `sortOrder = max + 1` (appended to end). The old hardcoded `CATEGORY_SLUG_ORDER` in `client/src/lib/category-order.ts` is no longer used — ordering is fully DB-driven.

### Tag Parent Categories

Tags (derived from `specificCategories` on tools) can be assigned a parent category from the fixed category list. The `tag_categories` table stores tag-slug -> category-id mappings. Tags without a parent show a "Parent Missing" warning in the admin. The admin tags page has an "Auto-assign Parents" button that uses AI to batch-assign parents, and a manual dropdown per tag. New tags created during tool generation are auto-assigned via AI.

### Tool Verification

Tools have an `isVerified` boolean field (default `false`). Admin can toggle via the checkmark icon button in each tool row or the `PATCH /api/admin/tools/:id/verify` endpoint. Verified tools show a blue "Verified" badge on the public detail page. Admin has Verified/Unverified filter buttons to filter the tool list. The `isVerified` field is included in export/import backups.

### Admin Panel

Accessible at `/admin` — no login required (client-side only access control).

### Data Restore

Go to `/admin/settings` → Import Backup → upload the `.zip` backup file from the original Repl.

---

## Workspace Structure (pnpm monorepo)

```text
artifacts-monorepo/
├── nixron/                 # Main Nixron app (standalone Express+React)
├── artifacts/              # Deployable applications
│   ├── nixron-app/         # Artifact wrapper for nixron (routes / to port 21923)
│   └── api-server/         # Express API server (proxies to nixron)
├── lib/                    # Shared libraries
│   ├── api-spec/           # OpenAPI spec + Orval codegen config
│   ├── api-client-react/   # Generated React Query hooks
│   ├── api-zod/            # Generated Zod schemas from OpenAPI
│   └── db/                 # Drizzle ORM schema + DB connection
├── scripts/                # Utility scripts
│   └── start.sh            # Main startup script
├── pnpm-workspace.yaml     # pnpm workspace config
├── tsconfig.base.json      # Shared TS options
├── tsconfig.json           # Root TS project references
└── package.json            # Root package
```

## Stack (pnpm workspace)

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **API framework**: Express 5
- **Database**: PostgreSQL + Drizzle ORM
- **Validation**: Zod (`zod/v4`), `drizzle-zod`
- **API codegen**: Orval (from OpenAPI spec)
- **Build**: esbuild (CJS bundle)

## Routing

- `/` → nixron-app artifact (port 21923) — the full Nixron app
- `/api` → api-server artifact (port 8080) — proxies to nixron at 21923
