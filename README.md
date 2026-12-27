# AtomKit Studio — My Atoms Demo

AtomKit Studio is an Atoms-like AI application-generation demo implemented as a pnpm TypeScript monorepo. A reviewer describes an app in natural language; a persistent multi-agent team negotiates a typed **AppSpec**, validates it, creates an immutable version, and renders a working application with real SQLite-backed CRUD, history, publishing, public pages, remix, queueing and Dev Mode tooling.

> Demo boundary: this repository implements a safe, typed application DSL and generic runtime, model-driven AppSpec generation, and React/HTML code generation compiled in a local npm build sandbox (fixed trusted Vite config, allow-listed text files, offline local toolchain, strict-CSP sandboxed iframe). It does **not** provide container/microVM-grade isolation, an arbitrary terminal, real Credits, or Atoms private sockets/accounts.

## What is implemented

### Generation and multi-agent productization

- Persistent project, message, run, event, agent message, proposal, critique, interaction, queue item, version, published site and record models.
- Mike / Emma / Bob / Alex / Validator negotiation flow with:
  - product-scope proposal;
  - blocking architecture critique;
  - revision;
  - architecture proposal;
  - AppSpec candidate;
  - validator tool call/result;
  - approval and consensus decision;
  - immutable version creation.
- REST recovery endpoints plus persistent SSE replay:
  - `GET /api/runs/:runId/events?afterSequence=0`
  - heartbeat and in-process live delivery.
- Guided Question Card flow: a run can pause with `awaiting_approval`, persist the answer, and resume after refresh.
- Persistent Prompt Queue Dock: create, edit, delete, pause, resume, claim and automatic drain after terminal runs.
- Offline deterministic Rule Agents use the same proposal/critique/protocol when no model key is configured.
- Dashboard Team/Solo switch is executed by the server: Team persists the full Mike / Emma / Bob / Alex / Validator negotiation; Solo persists `orchestrationMode: 'single-agent'` and runs an Alex + Validator fast path while retaining AppSpec validation, immutable versions, events and queue completion.
- Optional remote **Model Brain**: when a supported key and `MULTI_AGENT_MODE=auto|real` are present, model calls generate role-specific proposal, critique, revision and decision text. If a model turn fails, the run safely falls back to persistent Rule Agents and records the fallback.
- Model-driven **requirement → AppSpec** generation and editing: the model proposes a complete AppSpec (initial build or chat patch) constrained by the same Zod + semantic validator; output is normalized, bounded (pages/blocks/entities/field caps, string clipping) and validated before use. Invalid JSON, schema/semantic errors or provider failures fall back to the deterministic generator/edits and record a `spec.generation.fallback` event. Deterministic demand synthesis also produces a playable 2048 AppSpec baseline from prompt requirements (controls/features/score entity) without any preset template.
- Model-driven **requirement → React/HTML code** with an **npm build sandbox**: explicit React/HTML/JS/game requirements generate allow-listed source files (`index.html`, `src/**` .ts/.tsx/.js/.jsx/.css only), built by `npm run build` (trusted fixed Vite config, local offline toolchain, scrubbed env, timeout and size caps) into an immutable per-version artifact. A deterministic React 2048 implementation is the offline fallback. Built HTML/CSS/JS is inlined and served with a strict CSP (`connect-src 'none'`) inside a sandboxed iframe (no same-origin) on Preview, Studio, `/p/:slug` and Remix.

- **Pre-mounted Agent Skills:** every agent role has skills installed from `anthropics/skills` via the `skills` CLI (e.g. `npx skills add https://github.com/anthropics/skills --skill frontend-design`) under `.agents/skills` with `skills-lock.json`. Mounts: Mike → `internal-comms`, Emma → `doc-coauthoring`, Bob → `web-artifacts-builder`, Alex → `frontend-design` + `theme-factory`, Validator → `webapp-testing`. The server injects the mounted `SKILL.md` guidance into role brain prompts, AppSpec generation/editing prompts and React/HTML code generation/editing prompts; skill scripts are treated as advisory and never executed. `/api/agent-skills` exposes the mounts and Settings shows them in the Agent skill mounts panel.

### Provider configuration

- Default preset: **Volcengine Ark · Agent Plan**.
- Canonical Agent Plan OpenAI-compatible lane:
  - Base URL: `https://ark.cn-beijing.volces.com/api/plan/v3`
  - Default model: `ark-code-latest`
  - Docs: <https://ark.volcengine.com/region:cn-beijing/docs/agent-plan-personal-other-tools>
- The Agent Plan key is distinct from the general Ark platform key. Do not replace `/api/plan/v3` with the general `/api/v3` lane unless the provided key/plan explicitly supports it.
- Also includes an OpenAI-compatible preset and a deterministic offline preset.
- Keys are read from server environment variables or a request-scoped BYOK field. They are never persisted into versions, events, logs, AppSpecs or error responses.

### Generated application runtime

- Versioned, Zod-validated `AppSpec` DSL with pages, navigation, theme, blocks, entities and fields.
- Neutral built-in templates: CRM, Cafe bookings, Tasks, Feedback and Landing page.
- Generic React runtime used by Studio Preview, `/preview/:projectId`, public `/p/:slug` and the directly shareable template route `/templates/:templateId`.
- Runtime blocks include navbar, hero, features, stats, cards, entity table, record form, chart, FAQ, CTA, footer, rich text and a playable `game2048` block.
- Generated React/HTML code artifacts are served by dedicated routes (`/api/projects/:id/artifact`, `/api/projects/:id/code-preview/*`, `/api/public/sites/:slug/code/*`) and rendered in sandboxed iframes on Preview, Studio and public pages.
- Project-scoped `EntityRecord` persistence with server-side field validation.
- Public site data CRUD and public record creation controls.
- Stateless template preview: `POST /api/templates/preview-spec` generates a validated AppSpec without creating Project/Run rows, and a third, in-memory `template` DataScope lets visitors exercise the same runtime CRUD safely.
- Publish checks, immutable published version pointer, public URL, Discover listing and Remix with optional data copy.

### Manual Automations and multi-workspace

- The Automations page is a real persisted feature, not a simulator: a screenshot-faithful create/edit modal captures the task, run location (new chat vs an existing real chat with a project dropdown), custom daily schedule (repeat interval stepper, `HH:MM` time, IANA timezone), notification level and validation-gated submit.
- `Automation` / `AutomationRun` tables persist schedules and every execution. **Run now** returns `202` and executes through the real orchestrator: `new_chat` creates a real Project plus initial Agent Run; `existing_chat` starts an edit Run in the selected Project (or enqueues to its persistent Queue when a Run is active). Run rows settle from the real Agent Run terminal status and deep-link to `/projects/:id?run=<agentRunId>`.
- A real in-process scheduler starts with the API server (`AUTOMATION_SCHEDULER_ENABLED`, `AUTOMATION_SCHEDULER_INTERVAL_MS`, default 30 s) and claims due rows with an optimistic compare-and-set that advances `nextRunAt` before execution, so overlapping ticks cannot double-fire a schedule occurrence. The scheduler is intentionally not started inside `buildApp()` so inject-based tests own their timing.
- Multiple workspaces can be created from the AppShell rail switcher — the bottom-left workspace chip opens the menu and the 720px manager modal (the redundant Dashboard top "current workspace" bar was removed on 2026-12-26; at ≤640px the chip survives as an avatar-only button in the bottom nav) (`Workspace` table, protected built-in `local` default). Each workspace can bind the agent mode (`system` / `solo` / `team`), a model override and an Agent subset (`mike`/`emma`/`bob`/`alex`); blank, unknown or unbound values fall back to the `local` row and system defaults. The selected id persists in `localStorage['atomkit.workspaceId']`; deleting a workspace keeps its loosely-coupled Projects/Automations, which then run under default semantics.

### Version history and code workspace

- Immutable versions with title, description, source, creator, parent and structured diff.
- Deterministic summaries/highlights are available immediately and never block version creation.
- Optional asynchronous AI summary with deterministic fallback when the provider fails.
- Non-destructive restore creates a new `restore` version instead of deleting history.
- Virtual Code workspace artifacts derived from AppSpec:
  - `app.spec.json`
  - `manifest.json`
  - `database-schema.sql`
  - `api-contract.json`
  - `generated/content.site.ts`
  - `theme.css`
  - `README.md`
  - `seed.json`
- File tree/search, read-only viewer, copy and JSON export endpoints/UI.

### Web workspaces

- Dashboard, My Projects, Discover, Templates with direct `/templates/:templateId` preview, real manual Automations with run history, and Settings/Provider pages; workspace switching/management lives in the AppShell rail chip and its portaled manager modal rather than a Dashboard bar.
- Dense Studio TopBar with project switch/open preview/publish actions.
- `/projects/:projectId` and `/chat/:projectId?block=Editor|Preview|History|Data` compatibility routes.
- Chat/Working Process panels with agent turns, proposals, critiques and tool cards.
- Question Card, Queue Dock, Preview toolbar, Code workspace, Data panel, History drawer, Publish popover and basic Visual Editor selection/semantic patches.
- Public `/p/:slug` runtime route and standalone `/preview/:projectId`.

## Monorepo layout

```text
apps/
  web/       React 19 + Vite + React Router + TanStack Query studio/runtime
  server/    Fastify 5 + TypeScript + Prisma 6 + SQLite API/SSE/orchestrator
packages/
  shared/    AppSpec, Zod schemas, provider/negotiation/version contracts, pure generation/diff logic
docs/
  atoms-demo-design/  v1.2 product, architecture, API, UI, testing and provider/multi-agent design docs
test/
  setup-env.ts
  global-setup.ts
```

## Quick start

Requirements:

- Node.js 20+ (Node 22 recommended)
- pnpm 10.x

```bash
pnpm install

# Optional but recommended for local environment variables:
cp .env.example apps/server/.env

# Create/update the local SQLite schema:
pnpm db:push

# Start shared watch/build + web (5173) + API server (8787):
pnpm dev
```

Open:

- Web dev server: <http://localhost:5173>
- API health: <http://localhost:8787/api/health>

The Vite dev server proxies `/api` to `http://localhost:8787` by default. Override with `VITE_API_PROXY_TARGET` if needed.

### Production-style local run

```bash
pnpm build
pnpm db:push
pnpm --filter @atomkit/server start
```

Then open <http://localhost:8787>. The Fastify server serves `apps/web/dist` when the production build exists and falls back to API-only mode with a helpful message otherwise.

## Useful commands

```bash
pnpm test                 # 238 Vitest tests across 21 files: shared contracts, API flows, chat intent/transcript, security/concurrency, run polling, Starred filtering/clamping, localized template search, i18n dictionary completeness, automation schedule/form/store, workspace store/API and template preview store
pnpm typecheck            # Type-check workspace packages, server tests and Playwright E2E TypeScript
pnpm build                # Build shared, web and server
pnpm test:e2e             # Build production app, start isolated server, run 33 Playwright tests across 11 specs
pnpm db:generate          # Generate Prisma Client
pnpm db:push              # Push Prisma schema to the configured SQLite database
pnpm --filter @atomkit/web dev
pnpm --filter @atomkit/server dev
```

The Vitest suite uses an isolated SQLite database at `/tmp/atomkit-vitest.db` and forces deterministic offline agents, so it does not require an Ark/OpenAI key or network access.

### Browser E2E

The Playwright suite in [`e2e/`](./e2e) contains 33 Chrome tests across eleven spec files: eleven reviewer-facing flows, three responsive/accessibility regressions, nine typography/layout regressions (Dashboard headline contract, 390 px shell-route clipping audit, Studio Working Process flex-clipping, and the 404 mark metrics), one Starred-filter regression, three global language-switch tests, three direct template-preview tests, and three workspace/Automation tests (one workspace lifecycle plus two real Automation executions).

1. Dashboard → CRM generation → real record creation → reload persistence → Chinese chat edit.
2. Refresh-safe guided Question Card answer and run resume.
3. Publish popover checks → `/p/:slug` → public CRUD → Remix into Studio.
4. Code artifact search, accessible tabs, close/empty state, copy and JSON export.
5. Visual Editor semantic style patch persistence.
6. Version history descriptions and non-destructive restore.
7. Merged chat transcript restores per-run Agent summaries, deep-links into the selected Run's Working Process, and answers a progress question as a read-only report without creating a Run or Version.
8. While a guided Run is awaiting approval, inspecting an older terminal Run preserves the live-run banner, project-level Stop control, return-to-live navigation and Question Card resume.
9. An unknown `?run=` deep link falls back to an available Run, removes the dead parameter, and does not poll the missing Run forever; terminal Runs load events through one JSON replay instead of a permanent SSE/poll loop.
10. Persistent Prompt Queue pause/edit/delete/resume/drain.
11. Dashboard Team off → server-persisted Single Agent run → Solo process and empty proposal/critique review state.
12. At 390px, Studio switches between Preview/Code/Data, opens More/Provider/Publish surfaces, asserts there are no browser page errors, and keeps Studio/standalone preview page-level overflow at zero with accessible top-bar names.
13. At 390px, the public `/p/:slug` Remix bar wraps its action and slug without horizontal page overflow.
14. Settings provider/profile controls expose stable accessible names for labels, selects, textboxes and checkboxes.
15. On `/my-projects`, the Starred segmented filter requests `filter=starred` and renders only starred cards (zero unstarred star buttons); All restores the full list and search `q` composes with the Starred filter.
16. Settings → Language switches the whole workspace to English (shell chip, My Projects search chrome, Dashboard hero and settings copy), persists in `localStorage` across reload, syncs `<html lang>`, and restores the exact default Chinese UI; the page emits zero `pageerror`.
17. The language segmented control stays usable at 390 px with no horizontal overflow.
18. In English mode, `/templates` search finds cards by their translated descriptions/tags (`menu`, `negotiation`) while the canonical Chinese corpus stays searchable (`菜单`); a no-match query shows the localized empty state.
19. `/templates/crm` loads on a fresh full-page document load (shareable URL/SPA fallback), renders the real runtime inside the preview frame, creates a Contact through the in-memory template DataScope and sees it in the table; card/title/preview entry points navigate to the route and **Use this template** prefills the Dashboard composer; an unknown template id renders the localized not-found state with a working back control. Zero `pageerror` throughout.
20. From the AppShell bottom-left workspace chip, open **Manage workspaces**, create a workspace (mode/model/agent bindings), verify the persisted API contract, confirm the chip shows it after closing the manager and survives a full reload via `localStorage`, edit its bindings, then delete it through the UI and verify fallback to the protected `local` workspace.
21. Manual Automations: the screenshot-faithful modal enforces the labels/scope defaults/stepper and disabled-until-valid Create; a new-chat automation is persisted with the exact schedule contract, edited (task/time/label), paused and re-enabled, executed for real via **Run now** (`202`), observed reaching `succeeded` in the run history, and its deep link opens the produced `/projects/:id?run=...` Studio before UI deletion; an existing-chat automation runs inside a real API-created Cafe project and its deep link targets that project. Both tests assert zero `pageerror`.

The default Playwright web server builds the monorepo, applies the schema to `/tmp/atomkit-playwright.db`, starts the production server on `127.0.0.1:8899`, and forces `MULTI_AGENT_MODE=deterministic`, `AGENT_TURN_DELAY_MS=0`, `AI_VERSION_SUMMARY=false`, blank remote keys and a high E2E rate limit. The current project uses the installed Google Chrome channel (`channel: 'chrome'`) because the Playwright-managed browser cache is not assumed to be present.

```bash
# Full suite with the default isolated port/database:
pnpm test:e2e

# Repeat a run on a fresh isolated database/port:
E2E_PORT=8909 E2E_DATABASE_URL='file:/tmp/atomkit-e2e.db' \
  pnpm exec playwright test --project=chrome --reporter=list

# Run against an already-running app:
E2E_BASE_URL=http://127.0.0.1:8787 pnpm exec playwright test --project=chrome
```

The E2E server intentionally resets the default `/tmp/atomkit-playwright.db`; a custom `E2E_DATABASE_URL` is schema-synced but not deleted by the support script, so delete that file manually when a completely clean custom database is needed.

## Environment variables

The complete contract is in [`.env.example`](./.env.example). Key variables:

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `8787` | Fastify listen port |
| `DATABASE_URL` | `file:./atomkit-dev.db` | SQLite connection string |
| `WEB_DIST_DIR` | `../../apps/web/dist` in root `.env.example` | Built frontend directory served by Fastify |
| `PUBLIC_BASE_URL` | `http://localhost:8787` | Base used for generated `/p/:slug` URLs |
| `CORS_ORIGIN` | `http://localhost:5173` | Comma-separated allowed origins |
| `MULTI_AGENT_MODE` | `auto` | `auto`, `real`, or `deterministic` |
| `MODEL_PROVIDER` | `ark-agent-plan` | `ark-agent-plan`, `openai-compatible`, or `deterministic` |
| `ARK_BASE_URL` | `https://ark.cn-beijing.volces.com/api/plan/v3` | Ark Agent Plan OpenAI-compatible lane |
| `ARK_API_KEY` | empty | Server-side Agent Plan key; never expose to the client bundle |
| `ARK_MODEL` | `ark-code-latest` | Agent Plan default model |
| `OPENAI_BASE_URL` | empty | Optional OpenAI-compatible base URL |
| `OPENAI_API_KEY` | empty | Optional server-side key |
| `OPENAI_MODEL` | empty | Optional model override |
| `AI_VERSION_SUMMARY` | `true` | Attempt remote AI version summary when a key exists |
| `AGENT_TURN_DELAY_MS` | `80` | Makes local agent progression observable; tests set `0` |
| `PROVIDER_ALLOW_BROWSER_KEY` | `true` | Allow short-lived request-scoped BYOK keys |
| `PROVIDER_ALLOW_CUSTOM_BASE_URL` | `false` | Allow non-allowlisted remote provider hosts |
| `PROVIDER_ALLOW_LOOPBACK_BASE_URL` | `false` in production, `true` otherwise | Allow `localhost`/`127.0.0.1`/`::1` provider targets for local mock providers |
| `PROVIDER_CREDENTIAL_TTL_MS` | `1800000` | Lifetime for in-memory BYOK credential handoff IDs |
| `AUTOMATION_SCHEDULER_ENABLED` | `true` | Start the in-process Automation scheduler with the API server (never started by `buildApp()` in tests) |
| `AUTOMATION_SCHEDULER_INTERVAL_MS` | `30000` | Due-Automation claim tick interval; each tick CAS-claims due rows and advances `nextRunAt` before execution |

Legacy `GENERATOR_MODE=deterministic|llm-first|llm-only` is mapped to the current multi-agent mode for compatibility.

## Core API map

All normal API responses use the envelope:

```json
{ "success": true, "data": {} }
```

Errors use:

```json
{ "success": false, "error": { "code": "string", "message": "string", "details": {} } }
```

Main groups:

- `GET /api/health`
- Projects/messages: `/api/projects`, `/api/projects/:id`, `/api/projects/:id/messages`, `/api/projects/:id/working-spec`
- Runs/SSE: `/api/projects/:id/runs`, `/api/runs/:runId`, `/api/runs/:runId/events`, `/api/runs/:runId/agent-messages`, `/api/runs/:runId/proposals`, `/api/runs/:runId/critiques`, `/api/runs/:runId/negotiation`, `POST /api/runs/:runId/stop`
- Queue/interactions: `/api/projects/:id/queue`, `/queue/pause`, `/queue/resume`, `/interactions/:interactionId/respond`
- Versions/files: `/api/projects/:id/versions`, `/versions/:versionId/restore`, `/versions/:versionId/summary`, `/files`, `/files/content`, `/export`
- Data: `/api/projects/:id/data/:entity` CRUD
- Publish: `/api/projects/:id/publish/check`, `/publish`, `DELETE /publish`
- Public: `/api/discover`, `/api/public/sites/:slug`, `/api/public/sites/:slug/remix`, `/api/public/sites/:slug/data/:entity` CRUD
- Templates: `POST /api/templates/preview-spec` (stateless validated AppSpec for `/templates/:id`)
- Automations: `GET/POST /api/automations` (`?workspaceId=` filter), `GET/PATCH/DELETE /api/automations/:id`, `GET /api/automations/:id/runs`, `POST /api/automations/:id/run-now` (`202`, real execution)
- Workspaces: `GET/POST /api/workspaces`, `GET/PATCH/DELETE /api/workspaces/:id` (the built-in `local` workspace is protected)
- Provider: `GET /api/provider/status`, `GET /api/provider/presets`, `POST /api/provider/test`

## Docker / deployment with persistent SQLite volume

```bash
docker compose up --build
```

The Compose file creates a named `atomkit-data` volume mounted at `/data` and sets `DATABASE_URL=file:/data/atomkit.db`. Provide `ARK_API_KEY` in the host environment or a deployment secret when model-assisted agent text/summaries are desired.

For a single-service platform (Railway, Render, Fly.io, etc.):

1. Use the root `Dockerfile`.
2. Expose port `8787` or let the platform inject `PORT`.
3. Mount a persistent disk to `/data`.
4. Set `DATABASE_URL=file:/data/atomkit.db`.
5. Set `PUBLIC_BASE_URL` to the real HTTPS deployment origin.
6. Configure `ARK_API_KEY` as a server secret if using Ark.

### Public demo deployment hardening

The exam demo intentionally allows reviewer access without registration, so the default configuration optimizes for a smooth anonymous walkthrough rather than multi-tenant isolation. Before exposing it on the public internet:

- Run the Node service as a single replica for this SQLite/in-memory-credential/in-process-lock implementation. Multiple replicas would require a shared database, distributed locking and a shared ephemeral credential store.
- Put the app behind the platform's trusted HTTPS proxy/load balancer. Fastify is configured with `trustProxy: true` so it can read the forwarded client IP from that trusted hop; do not expose the port directly while trusting arbitrary `X-Forwarded-For` headers.
- Treat the built-in IP rate limiter as best-effort abuse protection. It is in-process and can be affected by proxy configuration or distributed traffic; add platform/WAF rate limits and monitoring for a real public event.
- Avoid placing a paid server-side `ARK_API_KEY` in an untrusted anonymous deployment unless platform-level quotas, alerting and spend limits are configured. Prefer reviewer-supplied short-lived BYOK keys or an authenticated gateway for broader exposure.
- Keep `PROVIDER_ALLOW_CUSTOM_BASE_URL=false` unless the deployment is trusted. Enabling custom provider origins creates a limited authenticated server-side request surface; the server does not attach a global provider key to a changed provider kind/origin, but it can still issue the fixed chat-completion request to the supplied HTTPS target.
- Keep `PROVIDER_ALLOW_LOOPBACK_BASE_URL=false` in hosted production deployments. It defaults to false under `NODE_ENV=production`; enable it only for local mock-provider development. Provider base URLs reject userinfo, query strings and fragments so secrets cannot be persisted in `baseUrl`, and server-side provider fetches use `redirect: 'error'` to prevent redirect-based pivots.
- Keep `.env`, SQLite files, backups and volume snapshots private, and verify that deployment logs and error monitoring retain the existing redaction behavior. Pre-hardening local databases may contain legacy plaintext provider rows and should be deleted or sanitized before any hosted deployment.
- Do not put provider keys or other secrets in URL query strings or ad-hoc cookie headers. The redactor and request-log serializer cover known secret assignments, common cookie pairs, sensitive query names and configured server keys, but log redaction is defense-in-depth rather than a guarantee for arbitrary future parameter names.

SQLite with a persistent volume is appropriate for this reviewer/demo workload. For multi-instance production scale, replace Prisma's SQLite datasource with PostgreSQL and run migrations.

## Testing strategy

- Shared pure tests cover template validity, prompt generation, immutable edits, field additions, diffs, deterministic summaries and virtual artifacts.
- Fastify integration tests use `app.inject` and cover:
  - health/provider presets;
  - project creation and completed negotiation;
  - persisted messages/proposals/critiques/consensus;
  - Team-off `single-agent` orchestration with Alex/Validator messages and no proposals/critiques;
  - Solo remote-brain failure fallback that preserves `single-agent` identity and clears recovered run errors;
  - ephemeral BYOK credential handoff, including run-budget/queue JSON non-persistence, queue enqueue-time validation, queue drain restoration, origin-scoped global-key inheritance, rejection of client-supplied credential IDs and rejection of credentials/query parameters embedded in `baseUrl`;
  - secret-aware provider/error redaction for run errors, queue failures, version-summary events, logs, nested API error details and API error envelopes, including structured assignment, Bearer/auth-scheme, XML, cookie and URL-userinfo patterns;
  - per-project run/queue critical-section locking and atomic duplicate guided-response handling, including replay-driven recovery when a detached resume was lost and failure-safe provider resolution after a CAS resume;
  - record validation/CRUD;
  - chat intent recognition for progress/status questions versus real edit requests;
  - merged main-chat transcript projections from persistent messages and Run summaries;
  - synchronous read-only progress reports and no-op Run handling for unsupported chat edits;
  - chat edits and version descriptions;
  - queue pause/edit/delete/resume/drain;
  - guided question pause/resume;
  - non-destructive restore;
  - files/export;
  - publish, public CRUD, Discover and Remix.
- Automation API tests exercise validation, manual create/edit with recomputed `nextRunAt`, real `new_chat` and `existing_chat` executions (project/message/AgentRun/settled history), the scheduler `runDueAutomations` CAS claim with no double-fire on a second tick, and cascade delete; Workspace API tests cover create/read/update/delete plus the protected default and fallback resolution.
- Model-driven generation tests cover AppSpec initial/edit validation, correction retries, redacted deterministic fallbacks and orchestrator events; React/HTML code generation, file allow-list validation, the real npm build sandbox, code artifact preview/CSP/publish/remix and build-failure fallback. Thirty-seven Playwright browser tests across thirteen specs cover the golden path plus guided questions, publish/public/Remix, Runtime AI, prompt-driven React 2048 code artifacts, Code workspace, Visual Editor, History restore, merged chat history/progress behavior, historical-Run versus live-Run controls, unknown-Run deep-link recovery and terminal event replay, Queue Dock recovery, the Team-off Solo path, permanent 390px responsive/accessible-name regressions, the typography/clipping audit, the global language switch and English template search, the Starred filter, direct template preview with in-memory CRUD, the workspace lifecycle, and the full manual-Automation lifecycle with two real backend executions. See [Browser E2E](#browser-e2e) for commands and isolation details.

## Security and privacy notes

- No real Atoms IDs, private project names, cookies, tokens, screenshots, Ark keys, account IDs or TRN values are included.
- `.env`, SQLite databases, logs and local scratch files are git-ignored.
- Provider keys are server-side secrets. Request-scoped BYOK keys live only in a project-scoped, TTL-bound in-memory credential store and are referenced by an opaque server-generated ID while a run/queue item is in process; client-supplied credential IDs are stripped by schema validation, and keys are not written to run budgets, queue rows, events, versions, artifacts, queue API responses or logs. Server restart or TTL expiry intentionally drops the raw key; an affected queued run records an observability event and falls back to available server/deterministic behavior instead of reading a persisted secret.
- The Settings provider tester keeps an entered key in React state by default. It also offers an explicit, warned, opt-in 12-hour `localStorage` convenience copy for repeat local testing; that browser copy is separate from the server's 30-minute project-scoped handoff, is never written by the server, and should remain disabled on shared or public machines.
- A configured server provider key is inherited only when an override keeps the same provider kind and normalized base URL/origin. A caller-supplied custom origin must provide its own BYOK key, preventing the global Ark/OpenAI credential from being forwarded to an unrelated target. Provider status events use the same resolved scope, so a keyless custom-origin override cannot report the global key as configured.
- Provider/upstream errors are passed through a secret-aware redactor before becoming API error messages, run/queue persistence, agent/version events, detached-task logs or Fastify error logs. It masks known literal and URL-encoded server/provider keys plus auth-scheme, structured key assignment, XML (including tag attributes), every semicolon-separated cookie pair and URL-userinfo patterns, recursively sanitizes error `details` without mutating the original object, redacts macOS/Linux/container/mounted-volume/Windows filesystem paths and sensitive query parameters in request logs/404 URLs, and caps message length. Trusted validation prose without a secret separator is preserved.
- Run creation and queue draining use a per-project in-process async lock around check-then-create critical sections; interaction responses use compare-and-set state transitions and can safely replay continuation if a detached resume was lost. Provider resolution after a resume is inside the run failure boundary so an invalid legacy override cannot wedge the run in `queued`. This lock is single-process only.
- Remote provider base URLs are restricted to an HTTPS allowlist unless explicit custom-host configuration is enabled; loopback targets are separately gated and disabled by default in production. Userinfo, query strings and fragments in provider base URLs are rejected before queue/run persistence, and provider requests do not follow redirects.
- Public demo endpoints intentionally have no registration/auth. Reviewer data should be non-sensitive; the Publish check surfaces this boundary, and the deployment section documents trusted-proxy, rate-limit, single-replica and paid-key precautions.

## Honest completion status

- **Local full-stack demo:** implemented and covered by automated tests/build checks.
- **Model-driven generation, React code sandbox and runtime AI pass on 2026-12-27:** latest gates: `pnpm typecheck` (all workspaces + server tests + E2E TypeScript) exit 0, **339/339 Vitest across 34 files**, `pnpm build` (web `index-DWbuBTF-.js`), and **42/42 Playwright Chrome tests across 15 specs (1.2 m, port 8901, isolated `/tmp/atomkit-playwright.db`)**. Live 8899 smoke with the configured Ark key verified: (1) a React 2048 prompt called the model for 4 source files, built them in the npm sandbox and served the playable iframe at preview/publish; (2) a reading-notes prompt produced a validated `读书笔记` AppSpec with a `Book` entity; (3) publishing the code project served `/api/public/sites/:slug/code/index.html` with strict CSP. Runtime AI Assist (summarize/classify/assistant with server proxy and quotas) from the previous round remains covered.
- **Local verification on 2026-12-26:** `pnpm typecheck` (including `tsconfig.e2e.json`), `pnpm test` (60/60 Vitest tests across 10 files), `pnpm build`, and `pnpm test:e2e` (11/11 Playwright tests using installed Google Chrome against the production server with deterministic agents) all passed in this workspace after the Team-off/Single-Agent, provider-honesty, ephemeral BYOK credential handoff, atomic guided-response resume, Code workspace keyboard/navigation, recursive error-detail/all-cookie-pair/request-URL-query redaction, base-URL credential rejection, production loopback gating, redirect-pivot hardening, origin-scoped credential inheritance, replay recovery, failure-safe resume and per-project run-lock hardening.
- **Local deployment and responsive optimization on 2026-12-26:** the production-style launcher `bash e2e/support/start-server.sh` served the rebuilt app at <http://127.0.0.1:8899/dashboard> with isolated `/tmp/atomkit-playwright.db`. The pre-existing suite first passed 8/8; a new 3-test responsive/accessibility spec then reproduced 390px Studio/public-bar overflow and missing accessible names for CSS-hidden icon actions. The fixes added grid/flex `min-width: 0` constraints, mobile top-bar compaction, public bar wrapping/order and dynamic `aria-label`/`title` values; the final full run passed 11/11. Details are recorded in [`docs/atoms-demo-design/06-delivery-testing-and-submission.md`](./docs/atoms-demo-design/06-delivery-testing-and-submission.md#341-2026-12-26-本地部署完整-playwright-与移动端回归记录).
- **Post-review mobile hardening on 2026-12-26:** expanding the Studio mobile regression to Preview/Code/Data switching plus More/Provider/Publish open/close and a `pageerror` collector caught a real Studio Data-tab crash (`Data components must be rendered inside DataScopeContext`). `EntityTable`/`RecordForm` now honor an explicit `scope` prop through an optional context instead of calling the throwing context hook unconditionally, and record-query/mutation hooks safely accept a null scope until one is available. The same follow-up kept the mobile brand logo visible while hiding only the wordmark, made Share/Follow/Provider/Brand names contain their visible labels for WCAG Label in Name, removed duplicated long tooltips, and shortened overflow sampling. Final gate after this delta: `pnpm typecheck`, 60/60 Vitest, `pnpm build`, and 11/11 Playwright (19.2s) all passed.
- **Chat history and live-Run review hardening on 2026-12-26:** manual browser testing showed that sent messages were persisted but the main chat did not project completed Agent runs, making the Agent negotiation history appear absent. The fix adds a merged read model of raw `Message` rows and deterministic `run-summary:<runId>` assistant projections (no destructive migration or backfill), exposes `authorAgent`/`agentRole` consistently, adds synchronous read-only progress/status answers that do not create a Run or Version, and prevents unrecognized non-edits from fabricating a RichText change/version. Studio now separates the URL-inspected Run from the project's active `liveRun`, so opening an older Run no longer disables live polling, Stop, Queue refresh or the return banner; Run stream state and event keys are reset/scoped per Run, terminal Runs use one JSON event replay instead of a permanent SSE/poll loop, unknown `?run=` links recover without endless 404 polling, terminal historical queries stop polling, and local filesystem paths are redacted from persisted DTO/error text. The second review also expanded status-intent recall/precision cases and server test typechecking. Final gate after this delta: `pnpm typecheck` (including server tests), 112/112 Vitest across 11 files, `pnpm build`, and 14/14 Playwright Chrome tests against the production-style local server all passed. Details are recorded in [`docs/atoms-demo-design/06-delivery-testing-and-submission.md`](./docs/atoms-demo-design/06-delivery-testing-and-submission.md#342-2026-12-26-聊天历史进度询问与-live-run-查看状态修复).
- **Final review follow-up on 2026-12-26:** the third focused review found and the final tip closes two medium edge cases: the running/completion intent family now recognizes `在跑吗`、`运行完了吗`、`执行完了吗`、`生成完了吗` and question-mark-only forms while still sending terse imperatives such as `运行`、`跑完`、`处理好` to the edit path; Run-detail polling now stops only for a deterministic missing-run 404, so a transient 5xx/network background error with retained active-run data keeps the 2s recovery interval and initial non-404 load failures also retry. The same delta keeps a non-404 deep link on its requested Run while polling recovers, gives terminal event replay one bounded retry, replaces the misleading terminal “waiting for stream” empty state, and expands container/root/mounted-volume path redaction (`/data`, `/root`, `/mnt`, `/Volumes` and broad Windows paths). Gates immediately after the third-round fixes were 148/148 Vitest across 12 files. The resumed code and TypeScript targeted re-reviews both returned `APPROVE` with 0 CRITICAL/HIGH/MEDIUM/LOW findings; their two non-blocking suggestions were also absorbed before the final gate: colloquial completion questions such as `做完了吗`/`弄完了吗` now have seven additional positive/negative classifier cases (85 classifier tests total), and `run-polling.ts` reuses the canonical terminal-status guard from `run-status.ts` to prevent status-list drift. Final gates after that polish: `pnpm test` 155/155 across 12 files, `pnpm typecheck` (workspace packages, server tests and E2E TypeScript), `pnpm build` (CSS 90.04 kB, JavaScript 471.06 kB), targeted Studio Playwright 7/7 (11.8s), and full Playwright 14/14 (24.7s) against a rebuilt production-style server on `127.0.0.1:8899` using the preserved local database.
- **Typography and text-clipping audit on 2026-12-26:** the Dashboard `/dashboard` H1 could paint detached gradient fragments and look incomplete at tight CJK leading (`line-height: 1.05`, `letter-spacing: -0.055em`) combined with the Chromium `h1::first-line` + `background-clip: text` + transparent-fill path. The fix replaces the pseudo-element gradient with an explicit `.hero-title-accent` span, relaxes the headline to `line-height: 1.24` / `-0.02em` (mobile `clamp(28px, 8.2vw, 34px)`), and removes the fragile pseudo contract. The same audit covered `/my-projects`, `/discover`, `/templates`, `/automations`, `/settings/account`, Studio `/projects/:id` and `/chat/:id`, standalone `/preview/:id`, public `/p/:slug`, and the 404 route at 1440/DPR1, 1177/DPR2, 768/DPR2 and 390/DPR2: no other page had the fragment defect, but two real mobile clipping issues were fixed — the Dashboard `View all` tab action was pushed past 390 px and clipped by `.dashboard-bottom { overflow: hidden }` (tabs now wrap), and the Studio `Working Process` card was flex-shrunk to a few pixels inside the fixed-height `.chat-scroll` flex column because `overflow: hidden` dropped its automatic min-size (now `flex-shrink: 0`, with the mode chip hidden and chip wrapping allowed under 520 px). Display headings in the generated-app runtime (hero, section and CTA headings, stat values) and the 404 mark were also hardened against over-tight CJK metrics. A new `e2e/typography-layout.spec.ts` adds 9 regression tests; final gates were 155/155 Vitest (12 files), `pnpm typecheck` (including E2E TypeScript), `pnpm build`, and 23/23 Playwright Chrome tests (37.5 s) against the rebuilt production-style server on `127.0.0.1:8899`. Details are recorded in [`docs/atoms-demo-design/06-delivery-testing-and-submission.md`](./docs/atoms-demo-design/06-delivery-testing-and-submission.md#343-2026-12-26-首页标题文字碎片与全站排版裁切审计修复).
- **Global zh-CN⇄en switch and Starred-filter fix on 2026-12-26:** Settings gains a Language panel (`中文` / `English`) driving a zero-dependency source-keyed i18n core under `apps/web/src/i18n/` (Chinese canonical strings are the dictionary keys, so the default UI and all existing selectors stay byte-identical; English lookup with source fallback, `{token}` interpolation, `useSyncExternalStore` store plus `translateExternal` for non-React modules, `localStorage['atomkit.language']` persistence and `<html lang>` sync). About 30 surface files were converted; module-level Chinese data (example chips, agent roles, template/automation constants, quick prompts) is translated at render while click/submit payloads still send the original Chinese prompts, and a new 11-test Vitest integrity suite mechanically enforces that every wrapped Chinese key has an English value, no Han remains in EN values, interpolation tokens match, no template-literal `t()` keys exist, and chunk dictionaries do not conflict. The same round fixes the reported `/my-projects` Starred bug at the server contract: `GET /api/projects` now applies `filter=starred` (`where.starred = true`), the previously ignored `q` search (name/prompt `OR contains`), and clamped `pageSize` (1–100, with non-string repeated/bracket query shapes safely falling back to the default); eight server integration tests and one Playwright regression lock it, including the fixture-ordering lesson (wait for the initial run to finish before PATCHing names because the generator writes the AppSpec name before the run becomes terminal). The new i18n spec covers English switching/persistence/restore, the 390 px language control, and an English-mode `/templates` search regression. An independent read-only code review of the round returned **APPROVE (0 CRITICAL/HIGH)**; its one MEDIUM finding — English Templates search indexing only the canonical Chinese corpus — was fixed by a new pure `lib/template-search.ts` helper that indexes both canonical and translated fields, locked by seven Vitest cases (using the real English dictionary) and one Playwright case, and its `pageSize` robustness LOW was addressed with the `unknown` query guard plus four extra clamp/shape tests. Final gates: `pnpm typecheck` (all workspaces + E2E TypeScript) exit 0, **181/181 Vitest across 15 files**, `pnpm build` (CSS 91.13 kB / JS 497.62 kB), and **27/27 Playwright Chrome tests across 9 specs (41.7 s)** against the rebuilt production-style server on `127.0.0.1:8899`; an additional repo-external English-mode crawl of every route, Studio panel/drawer, standalone preview and public site found no Han in chrome except the intentional native `中文` endonym, with zero page errors. Generated-AppSpec business content and user data remain in their source language by design (data layer, not shell). Details are recorded in [`docs/atoms-demo-design/06-delivery-testing-and-submission.md`](./docs/atoms-demo-design/06-delivery-testing-and-submission.md#344-2026-12-26-全局中英文切换设置页与-my-projects-starred-筛选修复).
- **Template preview, real manual Automations and multi-workspace round on 2026-12-26:** three reported gaps are closed. (1) `/templates/:templateId` is a real, directly-browser-accessible/shareable preview route backed by the stateless `POST /api/templates/preview-spec` and the same interactive Runtime via a third in-memory `template` DataScope; the card/title/preview entry points navigate to it and **Use this template** prefills the Dashboard composer. The first E2E run caught a real blank-page crash — the shared wire AppSpec uses flat `theme.primaryColor` while the Runtime requires normalized `theme.colors.primary` — fixed by normalizing through `specFromResponse`, matching the public-site path. (2) The old localStorage Automations page is replaced by a full-stack manual feature: the screenshot-faithful create/edit modal (task; new/existing-chat radio cards with a real project dropdown; Custom/Daily schedule with interval stepper, time and IANA timezone; important-updates notice; Create disabled until valid; edit reuses the prefilled modal), persisted `Automation`/`AutomationRun` models, real `202` run-now execution through the existing orchestrator (new chat → real Project + initial Run; existing chat → edit Run or persistent Queue; run history settles from the real AgentRun and deep-links into the produced Studio Run), plus the real in-process scheduler started by `main.ts` with CAS due-row claims and `AUTOMATION_SCHEDULER_ENABLED/INTERVAL_MS` controls. (3) Home/Dashboard gains multi-workspace switching and management (create/edit/delete, agent mode, model and Agent bindings, protected built-in `local`, `localStorage['atomkit.workspaceId']` persistence, system-default fallback for unbound/unknown workspaces). The new E2E also caught and fixed a workspace-switcher race where the reset-to-default effect fired on stale list data before the create refetch settled; the effect now waits for `isFetching` to settle. Final gates after all fixes: `pnpm typecheck` (all workspaces + server test tsconfig + `tsconfig.e2e.json`) exit 0, **238/238 Vitest across 21 files** (+57 in six new files: automation form 17, automation schedule 18, workspace store 6, template preview store 4, Automation API/execution/scheduler 6, Workspace API 6), `pnpm build` (CSS 105.11 kB / JS 538.23 kB), and **33/33 Playwright Chrome tests across 11 specs (52.6 s)** against the rebuilt production-style server on `127.0.0.1:8899` with `/tmp/atomkit-playwright.db`, including two genuine Automation executions. Details are recorded in [`docs/atoms-demo-design/06-delivery-testing-and-submission.md`](./docs/atoms-demo-design/06-delivery-testing-and-submission.md#345-2026-12-26-模板直达预览手动-automations-真实调度执行与多工作区).
- **Dashboard workspace-bar removal and rail-modal portal fix on 2026-12-26:** per review feedback the redundant `.dashboard-workspace-bar` ("当前工作区" label + full switcher + hint) was deleted from `DashboardPage`, along with its dead CSS and the orphaned English dictionary entry; workspace create/edit/delete/bind stays available solely through the AppShell rail chip. Migrating the workspace E2E entry to the rail chip exposed a real latent defect: the manager `Modal` was rendered inline inside `.shell-rail`, whose `backdrop-filter` establishes a containing block for fixed descendants, so the 720px dialog was squeezed into the 248px rail and its checkbox labels intercepted pointer events. The shared `Modal` now portals to `document.body` via `createPortal` (fixes every rail/nested-modal case), and the ≤640px bottom nav keeps the switcher as a 44px avatar-only chip instead of hiding all of `.rail-bottom`. Gates after the change: `pnpm typecheck` exit 0, **238/238 Vitest across 21 files**, `pnpm build` (CSS 104.65 kB / JS 537.69 kB; `index-CKBN_Svo.css` / `index-CKX9z8Lx.js`), and **33/33 Playwright Chrome tests across 11 specs (~72 s)** including the migrated workspace lifecycle and the 390px responsive specs.
- **Whole-app Chinese localization sweep on 2026-12-26:** per feedback that menus/settings/items still mixed English after switching language, the shell, all primary pages, Automations modals/rows/empty states, Studio panels, runtime surfaces and the five built-in template AppSpecs were localized under the existing source-keyed i18n system; `studio/event-labels.ts` adds a display-only dual-track mapping for server-persisted English event titles and status/role/review enums (storage and API contracts unchanged), and the final cleanup renamed 30 mixed canonical keys (Dashboard/Discover/NotFound/Automation/Publish/Security note) while preserving every English dictionary value. The `Question` fallback is now `问题` and QuestionCard legends pass through `t()`. E2E selectors became bilingual regexes plus candidate-string helpers (e.g. customer page/status dropdowns). Gates: `pnpm typecheck` exit 0, **238/238 Vitest across 21 files**, `pnpm build` (`index-B6WgME9A.js` 551.82 kB / gzip 176.00 kB, `index-CKBN_Svo.css`), and **33/33 Playwright across 11 specs (1.1 m, port 8901, isolated `/tmp/atomkit-playwright.db`)**. Intentionally left English: brand/proper names, machine identifiers, env vars/URLs/artifact filenames, and server-generated free-text audit bodies (negotiation messages, proposal/critique text, version summaries, publish-check details). Details: [`docs/atoms-demo-design/06-delivery-testing-and-submission.md`](./docs/atoms-demo-design/06-delivery-testing-and-submission.md#347-2026-12-26-全站中文化扫尾左栏--设置--各一级页--studio--内置模板--e2e-双语选择器).
- **Offline multi-agent protocol:** persistent and runnable without external model access; UI/API labels distinguish `multi-agent-local` from `multi-agent-real`.
- **Remote model-driven generation (2026-12-27):** model-driven AppSpec generation/editing and React/HTML code generation were verified live against the configured Ark Agent Plan key (a React 2048 prompt produced 4 model source files built in the sandbox; a reading-notes prompt produced a validated Book AppSpec). Offline tests remain deterministic, and every model path keeps a deterministic fallback.
- **Code sandbox isolation boundary:** builds run in a per-build temporary workspace with allow-listed source files, a fixed trusted Vite config, offline local node_modules, scrubbed env, kill timeout and size caps; generated apps run in a sandboxed iframe with strict CSP. There is no container/microVM isolation, arbitrary npm dependency install or outbound-network sandbox — production hardening should move builds into containers/microVMs.
- **Container verification:** Dockerfile and Compose configuration are provided, but the image was not built in this particular workspace because no Docker CLI/daemon was available.
- **Public GitHub repository:** created and pushed to <https://github.com/xifengdai/atomkit-studio> (`main` branch, public). Hosted Online Demo deployment and Feishu submission/update remain pending explicit approval; do not claim an online demo URL until it is actually deployed and smoke-tested.
- **Reserved future work:** encrypted admin-managed `ProviderConfig` persistence, PostgreSQL migration, real external schedulers/integrations, ZIP export, full visual canvas drag-and-drop, and container/microVM-grade code build isolation.
