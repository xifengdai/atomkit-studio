import { validateAppSpec, type AppSpec } from '@atomkit/shared';
import {
  findSandboxCompatibilityIssues,
  resolveBuiltCodeFile,
  type CodeFileMap,
  type SandboxBuildResult,
} from './code-sandbox-service.js';

export interface PreviewVerificationCheck {
  id: string;
  status: 'pass' | 'fail';
  message: string;
}

export interface PreviewVerification {
  ok: boolean;
  checks: PreviewVerificationCheck[];
  issues: string[];
  summary: string;
}

function finish(checks: PreviewVerificationCheck[], passSummary: string, failPrefix: string): PreviewVerification {
  const issues = checks.filter((check) => check.status === 'fail').map((check) => check.message);
  const ok = issues.length === 0;
  return {
    ok,
    checks,
    issues,
    summary: ok ? passSummary : `${failPrefix}${issues.join('；')}`,
  };
}

/** Server-side checks that an AppSpec version can render in the generic runtime. */
export function verifyAppSpecPreview(spec: AppSpec): PreviewVerification {
  const validation = validateAppSpec(spec);
  const checks: PreviewVerificationCheck[] = [
    {
      id: 'schema',
      status: validation.valid ? 'pass' : 'fail',
      message: validation.valid
        ? 'AppSpec schema, page/entity references and CTA/anchor links are valid.'
        : validation.errors.map((issue) => `${issue.path}: ${issue.message}`).join('; '),
    },
    {
      id: 'renderable',
      status: spec.pages.length > 0 && spec.pages.every((page) => page.blocks.length > 0) ? 'pass' : 'fail',
      message: spec.pages.length > 0 && spec.pages.every((page) => page.blocks.length > 0)
        ? 'Every page has renderable blocks.'
        : 'One or more pages have no blocks to render.',
    },
  ];
  return finish(
    checks,
    '预览检查通过：AppSpec 已通过 schema、语义与链接校验，版本可渲染。',
    '预览检查未通过：',
  );
}

/**
 * Server-side preview verification for a built React/HTML code artifact.
 * Catches the failure mode where a build succeeds but the generated app
 * crashes immediately inside the sandboxed preview iframe (for example
 * accessing navigator.serviceWorker / localStorage under an opaque origin).
 */
export async function verifyCodePreview(files: CodeFileMap, build: SandboxBuildResult): Promise<PreviewVerification> {
  const checks: PreviewVerificationCheck[] = [];
  const buildOk = build.ok && build.buildStatus === 'built' && Boolean(build.buildId) && build.files.includes('index.html');
  checks.push({
    id: 'build',
    status: buildOk ? 'pass' : 'fail',
    message: buildOk ? 'npm sandbox build produced index.html.' : (build.error ?? build.log ?? 'Code build did not produce a preview artifact.'),
  });

  const sandboxIssues = findSandboxCompatibilityIssues(files);
  checks.push({
    id: 'sandboxCompatibility',
    status: sandboxIssues.length === 0 ? 'pass' : 'fail',
    message: sandboxIssues.length === 0
      ? 'Generated source avoids sandbox-incompatible browser APIs.'
      : sandboxIssues.join('; '),
  });

  let bundleOk = false;
  let bundleMessage = 'Built index.html could not be read for verification.';
  if (buildOk && build.buildId) {
    const html = await resolveBuiltCodeFile(build.buildId, 'index.html');
    const text = html?.content.toString('utf8') ?? '';
    bundleOk = text.length > 200 && text.includes('<script') && !text.includes('src="./assets/');
    bundleMessage = bundleOk
      ? 'Built index.html is self-contained with an inlined script bundle.'
      : 'Built index.html is empty, missing its script, or still references external assets.';
  }
  checks.push({ id: 'bundle', status: bundleOk ? 'pass' : 'fail', message: bundleMessage });

  return finish(
    checks,
    '预览检查通过：npm 沙箱构建成功，产物为自包含 HTML，生成代码未使用 sandbox 不兼容 API。',
    '预览检查未通过：',
  );
}
