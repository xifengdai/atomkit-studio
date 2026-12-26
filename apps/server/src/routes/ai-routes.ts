import type { FastifyInstance, FastifyReply } from 'fastify';
import { z } from 'zod';
import {
  ok,
  resolveRuntimeAiConfig,
  matchRuntimeAiAction,
  type AppSpec,
  type RuntimeAiActionRequest,
} from '@atomkit/shared';
import { prisma } from '../db.js';
import { AppError } from '../app-error.js';
import { env } from '../env.js';
import { aiQuota, hashClientIp, type QuotaDecision } from '../services/ai-quota-service.js';
import { globalProviderConfig } from '../services/provider-service.js';
import { executeRuntimeAi, runtimeAiRemoteReady } from '../services/runtime-ai-service.js';

const AiActionBodySchema = z.object({
  action: z.enum(['summarize', 'classify', 'assistant']),
  entity: z.string().trim().min(1).max(120).optional(),
  sourceField: z.string().trim().min(1).max(120).optional(),
  targetField: z.string().trim().min(1).max(120).optional(),
  text: z.string().max(4000).optional(),
  question: z.string().max(1000).optional(),
  record: z.record(z.string(), z.unknown()).optional(),
  records: z.array(z.record(z.string(), z.unknown())).max(20).optional(),
});

const PublicAiActionBodySchema = AiActionBodySchema.extend({
  text: z.string().max(2000).optional(),
  records: z.array(z.record(z.string(), z.unknown())).max(10).optional(),
});

type AiActionBody = z.infer<typeof AiActionBodySchema>;

interface ProjectParams {
  projectId: string;
}

interface SlugParams {
  slug: string;
}

async function loadProjectSpec(projectId: string): Promise<AppSpec> {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { workingSpecJson: true },
  });
  if (!project) throw AppError.notFound('project_not_found', 'Project not found.');
  return JSON.parse(project.workingSpecJson) as AppSpec;
}

async function loadPublishedSpec(slug: string): Promise<AppSpec> {
  const site = await prisma.publishedSite.findUnique({ where: { slug } });
  if (!site || !site.isPublished) {
    throw AppError.notFound('site_not_found', 'Published site not found or unpublished.');
  }
  const version = await prisma.appVersion.findUnique({ where: { id: site.versionId } });
  if (!version) throw AppError.notFound('version_not_found', 'Published version is missing.');
  return JSON.parse(version.specJson) as AppSpec;
}

function sourceTextOf(body: AiActionBody): string {
  if (body.text !== undefined) return body.text;
  if (body.record && body.sourceField) {
    const value = body.record[body.sourceField];
    return value === undefined || value === null ? '' : String(value);
  }
  return '';
}

/** Shared authorization: the client can only invoke actions derived from the spec. */
function authorizeAiRequest(spec: AppSpec, body: AiActionBody): void {
  const config = resolveRuntimeAiConfig(spec);
  if (!config.enabled) {
    throw new AppError(403, 'ai_disabled', 'This application has disabled AI actions.');
  }
  if (body.action === 'assistant') {
    if (!config.assistant) {
      throw new AppError(403, 'ai_assistant_disabled', 'This application has disabled the AI assistant.');
    }
    if (!body.question || !body.question.trim()) {
      throw AppError.badRequest('ai_question_required', 'A non-empty question is required for the assistant.');
    }
    return;
  }

  const coordinates: Pick<RuntimeAiActionRequest, 'action' | 'entity' | 'sourceField' | 'targetField'> = {
    action: body.action,
    ...(body.entity ? { entity: body.entity } : {}),
    ...(body.sourceField ? { sourceField: body.sourceField } : {}),
    ...(body.targetField ? { targetField: body.targetField } : {}),
  };
  const matched = matchRuntimeAiAction(config, coordinates);
  if (!matched) {
    throw AppError.badRequest(
      'ai_action_not_allowed',
      'This AI action is not exposed by the application specification.',
      { allowedActions: config.actions.map((action) => action.id) },
    );
  }
  if (!sourceTextOf(body).trim()) {
    throw AppError.badRequest('ai_input_required', 'The AI action needs non-empty source text.');
  }
}

function quotaExceeded(reply: FastifyReply, decision: QuotaDecision, scope: string): AppError {
  reply.header('Retry-After', String(decision.retryAfterSeconds));
  return new AppError(429, 'ai_quota_exceeded', `AI quota exceeded for ${scope}.`, {
    scope,
    limit: decision.limit,
    retryAfterSeconds: decision.retryAfterSeconds,
  });
}

export async function aiRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/projects/:projectId/ai/status', async (request) => {
    const { projectId } = request.params as ProjectParams;
    const spec = await loadProjectSpec(projectId);
    const config = resolveRuntimeAiConfig(spec);
    const provider = globalProviderConfig();
    return ok({
      enabled: config.enabled,
      assistant: config.assistant,
      actions: config.actions,
      engine: runtimeAiRemoteReady(provider) ? 'model' : 'local',
      model: provider.model,
      limits: {
        projectDailyRequests: env.aiProjectDailyRequests,
        projectDailyTokens: env.aiProjectDailyTokens,
      },
    });
  });

  app.post('/api/projects/:projectId/ai/actions', async (request, reply) => {
    const { projectId } = request.params as ProjectParams;
    const parsed = AiActionBodySchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      throw AppError.badRequest('validation_error', 'Invalid AI action request.', parsed.error.flatten());
    }
    const body = parsed.data;
    const spec = await loadProjectSpec(projectId);
    authorizeAiRequest(spec, body);

    const requestQuota = aiQuota.consumeProjectRequest(projectId);
    if (!requestQuota.allowed) throw quotaExceeded(reply, requestQuota, 'project');
    if (aiQuota.projectTokensRemaining(projectId) <= 0) {
      const tokenDecision: QuotaDecision = {
        allowed: false,
        limit: env.aiProjectDailyTokens,
        remaining: 0,
        retryAfterSeconds: 60,
      };
      throw quotaExceeded(reply, tokenDecision, 'project-tokens');
    }

    const provider = globalProviderConfig();
    const result = await executeRuntimeAi({
      action: body.action,
      spec,
      ...(body.entity ? { entity: body.entity } : {}),
      ...(body.sourceField ? { sourceField: body.sourceField } : {}),
      ...(body.targetField ? { targetField: body.targetField } : {}),
      ...(body.text !== undefined ? { text: body.text } : {}),
      ...(body.record ? { record: body.record } : {}),
      ...(body.question !== undefined ? { question: body.question } : {}),
      ...(body.records ? { records: body.records } : {}),
      remoteEnabled: runtimeAiRemoteReady(provider),
      provider,
    });
    if (result.usage?.totalTokens) aiQuota.addProjectTokens(projectId, result.usage.totalTokens);

    return ok({
      ...result,
      quota: {
        remainingRequests: requestQuota.remaining,
        remainingTokens: aiQuota.projectTokensRemaining(projectId),
      },
    });
  });

  app.post('/api/public/sites/:slug/ai/actions', async (request, reply) => {
    const { slug } = request.params as SlugParams;
    const parsed = PublicAiActionBodySchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      throw AppError.badRequest('validation_error', 'Invalid AI action request.', parsed.error.flatten());
    }
    const body = parsed.data;
    const spec = await loadPublishedSpec(slug);
    authorizeAiRequest(spec, body);

    // Public routes are unauthenticated: strict per-IP-hour then per-site-day windows.
    const ipHash = hashClientIp(request.ip || 'unknown');
    const ipQuota = aiQuota.consumePublicIpRequest(ipHash);
    if (!ipQuota.allowed) throw quotaExceeded(reply, ipQuota, 'public-ip');
    const siteQuota = aiQuota.consumePublicSiteRequest(slug);
    if (!siteQuota.allowed) throw quotaExceeded(reply, siteQuota, 'public-site');

    const provider = globalProviderConfig();
    const result = await executeRuntimeAi({
      action: body.action,
      spec,
      ...(body.entity ? { entity: body.entity } : {}),
      ...(body.sourceField ? { sourceField: body.sourceField } : {}),
      ...(body.targetField ? { targetField: body.targetField } : {}),
      ...(body.text !== undefined ? { text: body.text } : {}),
      ...(body.question !== undefined ? { question: body.question } : {}),
      ...(body.records ? { records: body.records.slice(0, 10) } : {}),
      remoteEnabled: runtimeAiRemoteReady(provider),
      provider,
    });

    return ok({
      ...result,
      quota: { remainingRequests: siteQuota.remaining },
    });
  });
}
