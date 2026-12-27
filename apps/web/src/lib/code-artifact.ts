import type { ProjectArtifact } from './types';

/** Sandbox flags for generated React/HTML iframes: scripts run in an opaque origin (no same-origin). */
export const GENERATED_CODE_IFRAME_SANDBOX = 'allow-scripts allow-forms allow-modals allow-popups';

export function generatedCodePreviewUrl(artifact: ProjectArtifact | null | undefined): string | undefined {
  if (artifact?.artifactKind !== 'code') return undefined;
  if (artifact.code?.buildStatus !== 'built') return undefined;
  return artifact.code.previewUrl || undefined;
}

export function generatedCodePreviewUrlFromPublic(payload: unknown): string | undefined {
  if (!payload || typeof payload !== 'object') return undefined;
  const record = payload as { artifactKind?: unknown; code?: unknown };
  if (record.artifactKind !== 'code' || !record.code || typeof record.code !== 'object') return undefined;
  const code = record.code as { buildStatus?: unknown; previewUrl?: unknown };
  if (code.buildStatus && code.buildStatus !== 'built') return undefined;
  return typeof code.previewUrl === 'string' && code.previewUrl ? code.previewUrl : undefined;
}
