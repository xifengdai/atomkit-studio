import { rm } from 'node:fs/promises';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { env } from '../env.js';
import { buildDeterministicReact2048Files } from '../agents/code-templates/react-2048.js';
import {
  buildGeneratedCode,
  isValidBuildId,
  resolveBuiltCodeFile,
  validateCodeFiles,
} from './code-sandbox-service.js';

const builtIds: string[] = [];

afterAll(async () => {
  for (const buildId of builtIds) {
    await rm(path.join(env.codeSandboxRoot, buildId), { recursive: true, force: true }).catch(() => undefined);
  }
});

describe('validateCodeFiles', () => {
  it('accepts the deterministic React 2048 file set', () => {
    const result = validateCodeFiles(buildDeterministicReact2048Files('测试 2048'));
    expect(result.ok).toBe(true);
  });

  it('rejects unsafe paths, config files, oversized files and non-HTML entry files', () => {
    expect(validateCodeFiles({ 'index.html': '<html></html>', 'package.json': '{}' }).ok).toBe(false);
    expect(validateCodeFiles({ 'index.html': '<html></html>', '../escape.ts': 'x' }).ok).toBe(false);
    expect(validateCodeFiles({ 'index.html': '<html></html>', '/etc/passwd': 'x' }).ok).toBe(false);
    expect(validateCodeFiles({ 'index.html': '<html></html>', 'vite.config.ts': 'export default {}' }).ok).toBe(false);
    expect(validateCodeFiles({ 'index.html': '<html></html>', 'src/main.tsx': '' }).ok).toBe(false);
    expect(validateCodeFiles({ 'index.html': '<html></html>', 'src/main.tsx': 'x'.repeat(env.codeSandboxMaxFileChars + 1) }).ok).toBe(false);
    expect(validateCodeFiles({ 'src/main.tsx': 'console.log(1)' }).ok).toBe(false);
    expect(validateCodeFiles({ 'index.html': 'plain text only' }).ok).toBe(false);
    expect(validateCodeFiles(null).ok).toBe(false);
  });

  it('rejects generated code that uses browser APIs unavailable in the sandboxed preview iframe', () => {
    const html = '<!doctype html><html><body><div id="root"></div><script type="module" src="/src/main.tsx"></script></body></html>';
    for (const snippet of [
      'navigator.serviceWorker.register("/sw.js")',
      'window.localStorage.setItem("x", "1")',
      'indexedDB.open("db")',
      'document.cookie = "a=b"',
      'window.addEventListener("beforeinstallprompt", () => {})',
    ]) {
      const result = validateCodeFiles({ 'index.html': html, 'src/App.tsx': `export default function App(){ ${snippet}; return null; }` });
      expect(result.ok, snippet).toBe(false);
      if (!result.ok) expect(result.error).toContain('sandboxed preview iframe');
    }
  });

  it('rejects build ids outside the safe pattern and traversal file requests', async () => {
    expect(isValidBuildId('b_abc12345')).toBe(true);
    expect(isValidBuildId('../escape')).toBe(false);
    expect(await resolveBuiltCodeFile('../escape', 'index.html')).toBeNull();
    expect(await resolveBuiltCodeFile('b_doesnotexist', '../../etc/passwd')).toBeNull();
  });
});

describe('npm build sandbox', () => {
  it('builds generated React 2048 files into a servable dist artifact', async () => {
    const files = buildDeterministicReact2048Files('沙箱 2048');
    const result = await buildGeneratedCode({ files });
    if (result.buildId) builtIds.push(result.buildId);

    expect(result.ok, result.log).toBe(true);
    expect(result.buildStatus).toBe('built');
    expect(result.buildId).toMatch(/^b_[a-z0-9]+$/);
    expect(result.entry).toBe('index.html');
    expect(result.files).toEqual(['index.html']);

    const html = await resolveBuiltCodeFile(result.buildId, 'index.html');
    expect(html?.contentType).toContain('text/html');
    const htmlText = html?.content.toString('utf8') ?? '';
    expect(htmlText).toContain('沙箱 2048');
    expect(htmlText).toContain('<script type="module">');
    expect(htmlText).toContain('重新开始');
    expect(htmlText).toContain('<style>');
    expect(htmlText).not.toContain('src="./assets/');
  }, 60_000);

  it('returns a bounded failure result for broken generated code', async () => {
    const result = await buildGeneratedCode({
      files: {
        'index.html': '<!doctype html><html><body><div id="root"></div><script type="module" src="/src/main.tsx"></script></body></html>',
        'src/main.tsx': "import { createRoot } from 'react-dom/client';\ncreateRoot(document.getElementById('root')).render(<div>",
      },
    });
    expect(result.ok).toBe(false);
    expect(result.buildStatus).toBe('failed');
    expect(result.buildId).toBeNull();
    expect(result.log.length).toBeGreaterThan(0);
    expect(result.log.length).toBeLessThanOrEqual(4200);
  }, 60_000);
});
