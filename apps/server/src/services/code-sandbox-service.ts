import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, readdir, rename, rm, stat, symlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { env } from '../env.js';
import { redactFilesystemPaths } from './error-redaction.js';

/**
 * Generated React/HTML code build sandbox.
 *
 * Safety model (single-process demo, no Docker daemon required):
 * - Only whitelisted text source files are accepted (`index.html` plus
 *   `src/**` .ts/.tsx/.js/.jsx/.css). Model output can never supply
 *   package.json, lockfiles, Vite configs, shell scripts or dotfiles.
 * - The build runs `npm run build` inside a fresh temporary workspace with a
 *   fixed trusted `vite.config.mjs`, a fixed `package.json` build script, a
 *   scrubbed environment, offline npm flags, no install lifecycle scripts and
 *   a hard timeout + output caps.
 * - The local repo toolchain (`apps/web/node_modules`) is symlinked read-only
 *   so builds work offline without fetching arbitrary packages.
 * - Built assets are copied per build id and later served from a sandboxed
 *   iframe (no same-origin) with a strict CSP (connect-src 'none').
 */

export type CodeFileMap = Record<string, string>;

export interface CodeFileValidationSuccess {
  ok: true;
  files: CodeFileMap;
}

export interface CodeFileValidationFailure {
  ok: false;
  error: string;
}

export type CodeFileValidationResult = CodeFileValidationSuccess | CodeFileValidationFailure;

export interface SandboxBuildResult {
  ok: boolean;
  buildId: string | null;
  buildStatus: 'built' | 'failed';
  log: string;
  files: string[];
  entry: string | null;
  error?: string;
}

export interface BuiltCodeFile {
  content: Buffer;
  contentType: string;
}

const BUILD_ID_PATTERN = /^b_[a-z0-9]{8,40}$/;
const SOURCE_FILE_PATTERN = /^src\/(?:[A-Za-z0-9][A-Za-z0-9._-]*\/)*[A-Za-z0-9][A-Za-z0-9._-]*\.(?:tsx?|jsx?|css)$/;
const MAX_DIST_FILES = 120;
const MAX_DIST_BYTES = 8 * 1024 * 1024;
const MAX_LOG_CHARS = 4000;
const MAX_BUILD_OUTPUT_CHARS = 16_000;

const CONTENT_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.map': 'application/json; charset=utf-8',
};

function isSafeRelativePath(filePath: string): boolean {
  if (!filePath || filePath.length > 180) return false;
  if (filePath.includes('\0') || filePath.includes('\\') || filePath.startsWith('/')) return false;
  if (filePath.split('/').some((segment) => !segment || segment === '.' || segment === '..')) return false;
  return true;
}

const SANDBOX_FORBIDDEN_API_PATTERNS: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /\bnavigator\s*\.\s*serviceWorker\b/, label: 'navigator.serviceWorker (service workers are disabled in the sandboxed preview iframe)' },
  { pattern: /\bserviceWorker\s*\.\s*register\b/, label: 'serviceWorker.register' },
  { pattern: /\blocalStorage\b/, label: 'localStorage (unavailable in the opaque-origin sandbox; keep state in memory)' },
  { pattern: /\bsessionStorage\b/, label: 'sessionStorage' },
  { pattern: /\bindexedDB\b/, label: 'indexedDB' },
  { pattern: /\bdocument\s*\.\s*cookie\b/, label: 'document.cookie' },
  { pattern: /\bbeforeinstallprompt\b/, label: 'beforeinstallprompt/PWA install prompt' },
  { pattern: /\bNotification\s*\.\s*requestPermission\b/, label: 'Notification.requestPermission' },
  { pattern: /\bcaches\s*\.\s*open\b/, label: 'Cache Storage' },
];

/** APIs that crash or are unavailable inside the opaque-origin sandboxed iframe. */
export function findSandboxCompatibilityIssues(files: CodeFileMap): string[] {
  const issues: string[] = [];
  for (const [filePath, content] of Object.entries(files)) {
    for (const { pattern, label } of SANDBOX_FORBIDDEN_API_PATTERNS) {
      if (pattern.test(content)) issues.push(`${filePath}: ${label}`);
    }
  }
  return issues;
}

/** Validate and copy a model/deterministic generated file map. */
export function validateCodeFiles(input: unknown): CodeFileValidationResult {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { ok: false, error: 'Generated code must be an object mapping file paths to text contents.' };
  }
  const entries = Object.entries(input as Record<string, unknown>);
  if (entries.length === 0) return { ok: false, error: 'Generated code contains no files.' };
  if (entries.length > env.codeSandboxMaxFiles) {
    return { ok: false, error: `Generated code exceeds the ${env.codeSandboxMaxFiles}-file limit.` };
  }
  const files: CodeFileMap = {};
  let totalChars = 0;
  for (const [rawPath, rawContent] of entries) {
    const filePath = rawPath.trim();
    if (!isSafeRelativePath(filePath)) return { ok: false, error: `Unsafe generated file path: ${rawPath}` };
    if (filePath !== 'index.html' && !SOURCE_FILE_PATTERN.test(filePath)) {
      return { ok: false, error: `Generated file path is not allowed: ${filePath}` };
    }
    if (typeof rawContent !== 'string') return { ok: false, error: `Generated file ${filePath} must be text.` };
    if (rawContent.length === 0) return { ok: false, error: `Generated file ${filePath} is empty.` };
    if (rawContent.length > env.codeSandboxMaxFileChars) {
      return { ok: false, error: `Generated file ${filePath} exceeds the ${env.codeSandboxMaxFileChars}-character limit.` };
    }
    totalChars += rawContent.length;
    if (totalChars > env.codeSandboxMaxTotalChars) {
      return { ok: false, error: `Generated code exceeds the ${env.codeSandboxMaxTotalChars}-character total limit.` };
    }
    files[filePath] = rawContent;
  }
  if (!files['index.html']) return { ok: false, error: 'Generated code must include index.html.' };
  if (!/<html[\s>]/i.test(files['index.html'])) return { ok: false, error: 'index.html must contain an HTML document.' };
  const sandboxIssues = findSandboxCompatibilityIssues(files);
  if (sandboxIssues.length > 0) {
    return {
      ok: false,
      error: `Generated code uses APIs unavailable in the sandboxed preview iframe: ${sandboxIssues.join('; ')}. Remove service workers/PWA install flows and browser storage; keep all state in memory so the preview always renders.`,
    };
  }
  return { ok: true, files };
}

function sanitizeBuildLog(raw: string, sandboxDir: string): string {
  const withoutRoot = raw.split(sandboxDir).join('<sandbox>');
  return redactFilesystemPaths(withoutRoot).slice(0, MAX_LOG_CHARS);
}

interface SpawnResult {
  exitCode: number | null;
  stdout: string;
  stderr: string;
  timedOut: boolean;
  spawnError?: string;
}

function runCommand(command: string, args: string[], cwd: string, timeoutMs: number): Promise<SpawnResult> {
  return new Promise((resolve) => {
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    let settled = false;
    const child = spawn(command, args, {
      cwd,
      env: {
        PATH: process.env.PATH ?? '',
        HOME: cwd,
        CI: '1',
        NODE_ENV: 'production',
        npm_config_offline: 'true',
        npm_config_audit: 'false',
        npm_config_fund: 'false',
        npm_config_update_notifier: 'false',
        NO_COLOR: '1',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
      shell: false,
    });
    const finish = (result: SpawnResult): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(result);
    };
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGKILL');
    }, timeoutMs);
    child.stdout.on('data', (chunk: Buffer) => {
      if (stdout.length < MAX_BUILD_OUTPUT_CHARS) stdout += chunk.toString('utf8');
    });
    child.stderr.on('data', (chunk: Buffer) => {
      if (stderr.length < MAX_BUILD_OUTPUT_CHARS) stderr += chunk.toString('utf8');
    });
    child.on('error', (error) => {
      finish({ exitCode: null, stdout, stderr, timedOut, spawnError: error.message });
    });
    child.on('close', (code) => {
      finish({ exitCode: code, stdout, stderr, timedOut });
    });
  });
}

const TRUSTED_PACKAGE_JSON = JSON.stringify({
  name: 'atomkit-generated-app',
  private: true,
  version: '0.0.0',
  type: 'module',
  scripts: { build: 'vite build' },
  dependencies: { react: '^19.1.0', 'react-dom': '^19.1.0' },
  devDependencies: { vite: '^7.1.0', '@vitejs/plugin-react': '^5.0.0' },
}, null, 2);

const TRUSTED_VITE_CONFIG = [
  "import react from '@vitejs/plugin-react';",
  'export default {',
  '  plugins: [react()],',
  "  base: './',",
  '  build: {',
  '    outDir: "dist",',
  '    emptyOutDir: true,',
  '    sourcemap: false,',
  '    assetsInlineLimit: 100000000,',
  '    rollupOptions: { output: { inlineDynamicImports: true } },',
  '  },',
  "  logLevel: 'warn',",
  '};',
  '',
].join('\n');

function inlineAssetIntoHtml(html: string, assetPath: string, tag: 'script' | 'style', content: string): string {
  const escaped = assetPath.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (tag === 'script') {
    const safe = content.replace(/<\/script/gi, '<\\/script');
    const pattern = new RegExp(`<script\\b[^>]*\\bsrc=["']\\.?\\/?${escaped}["'][^>]*>\\s*</script>`, 'gi');
    // A function replacer avoids `$&`/`$'` expansion inside bundled JS.
    return html.replace(pattern, () => `<script type="module">${safe}</script>`);
  }
  const safe = content.replace(/<\/style/gi, '<\\/style');
  const pattern = new RegExp(`<link\\b[^>]*\\bhref=["']\\.?\\/?${escaped}["'][^>]*>`, 'gi');
  return html.replace(pattern, () => `<style>${safe}</style>`);
}

/**
 * Inline the single built JS/CSS bundle into index.html. Sandboxed iframes
 * without allow-same-origin have an opaque origin, so CSP `'self'` cannot
 * authorize subresource loads; inlining lets us keep a strict
 * `script-src 'unsafe-inline'` CSP with no network or cross-origin access.
 */
async function inlineBuiltBundle(distDir: string): Promise<void> {
  const indexPath = path.join(distDir, 'index.html');
  let html = await readFile(indexPath, 'utf8');
  const assetFiles = (await listFilesRecursive(distDir))
    .map((file) => file.path)
    .filter((file) => file.startsWith('assets/'));

  for (const assetPath of assetFiles) {
    const content = await readFile(path.join(distDir, assetPath), 'utf8');
    if (assetPath.endsWith('.js')) {
      html = inlineAssetIntoHtml(html, assetPath, 'script', content);
    } else if (assetPath.endsWith('.css')) {
      html = inlineAssetIntoHtml(html, assetPath, 'style', content);
    }
  }
  await writeFile(indexPath, html, 'utf8');
  for (const assetPath of assetFiles) {
    if (assetPath.endsWith('.js') || assetPath.endsWith('.css')) {
      await rm(path.join(distDir, assetPath), { force: true });
    }
  }
}

async function listFilesRecursive(rootDir: string, current = ''): Promise<Array<{ path: string; size: number }>> {
  const directory = path.join(rootDir, current);
  const entries = await readdir(directory, { withFileTypes: true });
  const files: Array<{ path: string; size: number }> = [];
  for (const entry of entries) {
    const relative = current ? `${current}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      files.push(...await listFilesRecursive(rootDir, relative));
    } else if (entry.isFile()) {
      const info = await stat(path.join(rootDir, relative));
      files.push({ path: relative, size: info.size });
    }
  }
  return files;
}

function failedResult(log: string): SandboxBuildResult {
  return { ok: false, buildId: null, buildStatus: 'failed', log, files: [], entry: null, error: log };
}

/** Build validated generated React/HTML files in a fresh isolated workspace with npm + Vite. */
export async function buildGeneratedCode(input: { files: unknown }): Promise<SandboxBuildResult> {
  const validation = validateCodeFiles(input.files);
  if (!validation.ok) return failedResult(validation.error);

  if (!existsSync(env.codeSandboxNodeModules)) {
    return failedResult('Sandbox toolchain is unavailable: local node_modules was not found.');
  }

  const buildId = `b_${randomUUID().replace(/-/g, '').slice(0, 24)}`;
  const sandboxDir = path.join(env.codeSandboxRoot, buildId);
  const sourceDir = path.join(sandboxDir, 'source');
  let log = '';

  try {
    await mkdir(sourceDir, { recursive: true });
    for (const [filePath, content] of Object.entries(validation.files)) {
      const target = path.resolve(sourceDir, filePath);
      if (!target.startsWith(`${path.resolve(sourceDir)}${path.sep}`)) {
        throw new Error(`Path traversal rejected for ${filePath}`);
      }
      await mkdir(path.dirname(target), { recursive: true });
      await writeFile(target, content, 'utf8');
    }
    await writeFile(path.join(sourceDir, 'package.json'), TRUSTED_PACKAGE_JSON, 'utf8');
    await writeFile(path.join(sourceDir, 'vite.config.mjs'), TRUSTED_VITE_CONFIG, 'utf8');
    await symlink(env.codeSandboxNodeModules, path.join(sourceDir, 'node_modules'), 'dir');

    const command = process.platform === 'win32' ? 'npm.cmd' : 'npm';
    const result = await runCommand(command, ['run', 'build'], sourceDir, env.codeSandboxTimeoutMs);
    log = sanitizeBuildLog(`${result.stdout}\n${result.stderr}`.trim(), sandboxDir);
    if (result.timedOut) {
      throw new Error(`Generated code build timed out after ${env.codeSandboxTimeoutMs}ms.`);
    }
    if (result.spawnError) {
      throw new Error(`Generated code build could not start: ${result.spawnError}`);
    }
    if (result.exitCode !== 0) {
      throw new Error(`Generated code build failed with exit code ${result.exitCode ?? 'unknown'}. ${log}`.trim());
    }

    const distDir = path.join(sourceDir, 'dist');
    const indexHtml = path.join(distDir, 'index.html');
    if (!existsSync(indexHtml)) throw new Error('Build finished without producing dist/index.html.');
    await inlineBuiltBundle(distDir);
    const builtFiles = await listFilesRecursive(distDir);
    if (builtFiles.length === 0 || builtFiles.length > MAX_DIST_FILES) {
      throw new Error(`Built output has an unsupported file count (${builtFiles.length}).`);
    }
    const totalBytes = builtFiles.reduce((total, file) => total + file.size, 0);
    if (totalBytes > MAX_DIST_BYTES) throw new Error('Built output exceeds the sandbox size limit.');

    const finalDistDir = path.join(sandboxDir, 'dist');
    await rename(distDir, finalDistDir);
    await rm(sourceDir, { recursive: true, force: true });
    await writeFile(path.join(sandboxDir, 'manifest.json'), JSON.stringify({
      buildId,
      builtAt: new Date().toISOString(),
      entry: 'index.html',
      files: builtFiles.map((file) => file.path),
    }, null, 2), 'utf8');

    return {
      ok: true,
      buildId,
      buildStatus: 'built',
      log,
      files: builtFiles.map((file) => file.path).sort(),
      entry: 'index.html',
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const finalLog = sanitizeBuildLog(log || message, sandboxDir);
    await rm(sandboxDir, { recursive: true, force: true }).catch(() => undefined);
    return failedResult(finalLog || message);
  }
}

export function isValidBuildId(buildId: string | null | undefined): buildId is string {
  return typeof buildId === 'string' && BUILD_ID_PATTERN.test(buildId);
}

/** Resolve one file from an immutable built artifact for HTTP serving. */
export async function resolveBuiltCodeFile(
  buildId: string | null | undefined,
  requestedPath: string | null | undefined,
): Promise<BuiltCodeFile | null> {
  if (!isValidBuildId(buildId)) return null;
  let relative = (requestedPath ?? '').replace(/^\/+/, '');
  try {
    relative = decodeURIComponent(relative);
  } catch {
    return null;
  }
  if (!relative || relative.endsWith('/')) relative = `${relative}index.html`;
  if (!isSafeRelativePath(relative)) return null;

  const distDir = path.resolve(env.codeSandboxRoot, buildId, 'dist');
  const target = path.resolve(distDir, relative);
  if (!target.startsWith(`${distDir}${path.sep}`)) return null;
  try {
    const info = await stat(target);
    if (!info.isFile()) return null;
    const content = await readFile(target);
    const extension = path.extname(target).toLowerCase();
    return { content, contentType: CONTENT_TYPES[extension] ?? 'application/octet-stream' };
  } catch {
    return null;
  }
}

export const SANDBOX_IFRAME_SANDBOX = 'allow-scripts allow-forms allow-modals allow-popups';
export const SANDBOX_CONTENT_SECURITY_POLICY = [
  "default-src 'none'",
  "script-src 'unsafe-inline'",
  "style-src 'unsafe-inline'",
  "img-src data: blob:",
  "font-src data:",
  "media-src data: blob:",
  "connect-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');
