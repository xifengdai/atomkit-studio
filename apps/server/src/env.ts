import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

function loadDotEnvFile(path: string): void {
  if (!existsSync(path)) return;
  const content = readFileSync(path, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const equals = line.indexOf('=');
    if (equals <= 0) continue;
    const key = line.slice(0, equals).trim();
    let value = line.slice(equals + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

const candidatePaths = [
  resolve(process.cwd(), '.env'),
  resolve(process.cwd(), 'apps/server/.env'),
  resolve(process.cwd(), '../../.env'),
];

for (const path of candidatePaths) loadDotEnvFile(path);

function number(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const value = Number(raw);
  return Number.isFinite(value) ? value : fallback;
}

function boolean(name: string, fallback: boolean): boolean {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(raw.toLowerCase());
}

const defaultDatabaseUrl = process.env.NODE_ENV === 'test' ? 'file:./atomkit-test.db' : 'file:./atomkit-dev.db';

export const env = {
  nodeEnv: process.env.NODE_ENV ?? 'development',
  host: process.env.HOST ?? '0.0.0.0',
  port: number('PORT', 8787),
  databaseUrl: process.env.DATABASE_URL ?? defaultDatabaseUrl,
  webDistDir: process.env.WEB_DIST_DIR ? resolve(process.cwd(), process.env.WEB_DIST_DIR) : resolve(process.cwd(), '../web/dist'),
  publicBaseUrl: process.env.PUBLIC_BASE_URL ?? 'http://localhost:8787',
  corsOrigin: process.env.CORS_ORIGIN ?? 'http://localhost:5173',
  logLevel: process.env.LOG_LEVEL ?? 'info',

  multiAgentMode: (process.env.MULTI_AGENT_MODE ?? 'auto') as 'auto' | 'real' | 'deterministic',
  modelProvider: process.env.MODEL_PROVIDER ?? 'ark-agent-plan',
  arkBaseUrl: process.env.ARK_BASE_URL ?? 'https://ark.cn-beijing.volces.com/api/plan/v3',
  arkApiKey: process.env.ARK_API_KEY ?? '',
  arkModel: process.env.ARK_MODEL ?? 'ark-code-latest',
  openaiBaseUrl: process.env.OPENAI_BASE_URL ?? '',
  openaiApiKey: process.env.OPENAI_API_KEY ?? '',
  openaiModel: process.env.OPENAI_MODEL ?? '',

  modelTimeoutMs: number('MODEL_TIMEOUT_MS', 30000),
  modelMaxRetries: number('MODEL_MAX_RETRIES', 1),
  agentMaxTurns: number('AGENT_MAX_TURNS', 24),
  agentMaxRevisionRounds: number('AGENT_MAX_REVISION_ROUNDS', 3),
  agentTurnDelayMs: number('AGENT_TURN_DELAY_MS', 80),
  aiVersionSummary: boolean('AI_VERSION_SUMMARY', true),

  providerMaxConcurrency: number('PROVIDER_MAX_CONCURRENCY', 2),
  providerMaxRunsPerIpPerHour: number('PROVIDER_MAX_RUNS_PER_IP_PER_HOUR', 20),
  providerMaxTokensPerRun: number('PROVIDER_MAX_TOKENS_PER_RUN', 24000),
  providerAllowBrowserKey: boolean('PROVIDER_ALLOW_BROWSER_KEY', true),
  providerAllowCustomBaseUrl: boolean('PROVIDER_ALLOW_CUSTOM_BASE_URL', false),
  providerAllowLoopbackBaseUrl: boolean(
    'PROVIDER_ALLOW_LOOPBACK_BASE_URL',
    process.env.NODE_ENV !== 'production',
  ),
  providerCredentialTtlMs: number('PROVIDER_CREDENTIAL_TTL_MS', 1_800_000),
  providerConfigEncryptionKey: process.env.PROVIDER_CONFIG_ENCRYPTION_KEY ?? '',
  adminToken: process.env.ADMIN_TOKEN ?? '',

  rateLimitMax: number('RATE_LIMIT_MAX', 600),

  // Runtime AI Assist quotas. In-memory fixed windows (single-process demo);
  // restarting the server resets counters.
  aiProjectDailyRequests: number('AI_PROJECT_DAILY_REQUESTS', 200),
  aiProjectDailyTokens: number('AI_PROJECT_DAILY_TOKENS', 120_000),
  aiPublicSiteDailyRequests: number('AI_PUBLIC_SITE_DAILY_REQUESTS', 100),
  aiPublicIpHourlyRequests: number('AI_PUBLIC_IP_HOURLY_REQUESTS', 20),

  automationSchedulerEnabled: boolean('AUTOMATION_SCHEDULER_ENABLED', true),
  automationSchedulerIntervalMs: number('AUTOMATION_SCHEDULER_INTERVAL_MS', 30_000),

  // Generated React/HTML code sandbox. Builds run in a fresh temporary
  // workspace with a fixed trusted Vite config and local toolchain; output is
  // copied to a per-build directory under codeSandboxRoot and served inside a
  // sandboxed iframe.
  codeSandboxRoot: process.env.CODE_SANDBOX_ROOT
    ? resolve(process.cwd(), process.env.CODE_SANDBOX_ROOT)
    : resolve(process.cwd(), 'data/code-builds'),
  codeSandboxNodeModules: process.env.CODE_SANDBOX_NODE_MODULES
    ? resolve(process.cwd(), process.env.CODE_SANDBOX_NODE_MODULES)
    : resolve(process.cwd(), 'apps/web/node_modules'),
  codeSandboxTimeoutMs: number('CODE_SANDBOX_TIMEOUT_MS', 60_000),
  codeSandboxMaxFiles: number('CODE_SANDBOX_MAX_FILES', 40),
  codeSandboxMaxFileChars: number('CODE_SANDBOX_MAX_FILE_CHARS', 120_000),
  codeSandboxMaxTotalChars: number('CODE_SANDBOX_MAX_TOTAL_CHARS', 500_000),

  // Pre-mounted agent skills installed under the project (for example via
  // `npx skills add https://github.com/anthropics/skills --skill frontend-design`).
  agentSkillsDir: process.env.AGENT_SKILLS_DIR
    ? resolve(process.cwd(), process.env.AGENT_SKILLS_DIR)
    : resolve(process.cwd(), '.agents/skills'),
};

export type AppEnv = typeof env;
