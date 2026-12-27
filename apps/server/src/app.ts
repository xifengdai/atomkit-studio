import Fastify, { type FastifyInstance, type FastifyRequest } from 'fastify';
import cors from '@fastify/cors';
import fastifyStatic from '@fastify/static';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fail } from '@atomkit/shared';
import { env } from './env.js';
import { errorToPayload } from './app-error.js';
import { projectRoutes } from './routes/project-routes.js';
import { providerRoutes } from './routes/provider-routes.js';
import { runRoutes } from './routes/run-routes.js';
import { queueAndInteractionRoutes } from './routes/queue-routes.js';
import { versionRoutes } from './routes/version-routes.js';
import { dataRoutes } from './routes/data-routes.js';
import { aiRoutes } from './routes/ai-routes.js';
import { artifactRoutes } from './routes/artifact-routes.js';
import { skillRoutes } from './routes/skill-routes.js';
import { publishRoutes } from './routes/publish-routes.js';
import { publicRoutes } from './routes/public-routes.js';
import { automationRoutes } from './routes/automation-routes.js';
import { workspaceRoutes } from './routes/workspace-routes.js';
import { templateRoutes } from './routes/template-routes.js';
import { ensureDefaultWorkspace } from './services/workspace-service.js';
import { registerRateLimit } from './plugins/rate-limit.js';
import { redactProviderError, redactRequestUrl, redactUnknownValue } from './services/error-redaction.js';

export async function buildApp(): Promise<FastifyInstance> {
  const serverSecrets = [env.arkApiKey, env.openaiApiKey];
  const app = Fastify({
    logger: {
      level: env.logLevel,
      serializers: {
        req(request: FastifyRequest) {
          return {
            method: request.method,
            url: redactRequestUrl(request.url),
            hostname: request.hostname,
            remoteAddress: request.ip,
          };
        },
      },
    },
    bodyLimit: 4 * 1024 * 1024,
    trustProxy: true,
  });

  await app.register(cors, {
    origin: env.corsOrigin.split(',').map((origin) => origin.trim()).filter(Boolean),
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id'],
  });

  app.setErrorHandler((error, request, reply) => {
    const payload = errorToPayload(error);
    const err = error as { statusCode?: number; code?: string; message?: string };
    const statusCode = typeof err.statusCode === 'number' ? err.statusCode : 500;
    const safeMessage = redactProviderError(error, serverSecrets);
    const safeDetails = payload.details === undefined
      ? undefined
      : redactUnknownValue(payload.details, serverSecrets);
    if (statusCode >= 500) {
      request.log.error({
        code: payload.code,
        statusCode,
        error: safeMessage,
        stack: error instanceof Error ? redactProviderError(error.stack ?? '', serverSecrets) : undefined,
      }, 'request failed');
    }
    reply.code(statusCode).send(
      fail(err.code ?? payload.code ?? 'request_failed', safeMessage || payload.message || 'Request failed', safeDetails),
    );
  });

  app.addHook('onRequest', async (_request, reply) => {
    reply.header('X-Content-Type-Options', 'nosniff');
    reply.header('Referrer-Policy', 'no-referrer');
    reply.header('X-Frame-Options', 'SAMEORIGIN');
  });

  await registerRateLimit(app);

  // Idempotently seed the built-in "local" system-default workspace so both
  // long-running servers and inject-based test apps resolve workspace bindings.
  await ensureDefaultWorkspace();

  await app.register(providerRoutes);
  await app.register(projectRoutes);
  await app.register(runRoutes);
  await app.register(queueAndInteractionRoutes);
  await app.register(versionRoutes);
  await app.register(dataRoutes);
  await app.register(aiRoutes);
  await app.register(artifactRoutes);
  await app.register(skillRoutes);
  await app.register(publishRoutes);
  await app.register(publicRoutes);
  await app.register(automationRoutes);
  await app.register(workspaceRoutes);
  await app.register(templateRoutes);

  const indexFile = join(env.webDistDir, 'index.html');
  if (existsSync(env.webDistDir) && existsSync(indexFile)) {
    await app.register(fastifyStatic, { root: env.webDistDir, prefix: '/', index: ['index.html'] });
    app.log.info({ webDistDir: env.webDistDir }, 'Serving built web assets');
  } else {
    app.log.warn({ webDistDir: env.webDistDir }, 'Web dist not found; API-only server. Run pnpm --filter @atomkit/web build.');
  }

  app.setNotFoundHandler((request, reply) => {
    if (request.url.startsWith('/api/')) {
      const safeRequestUrl = redactRequestUrl(request.url);
      reply.code(404).send(fail('not_found', `API route not found: ${request.method} ${safeRequestUrl}`));
      return;
    }
    if (existsSync(indexFile)) {
      reply.sendFile('index.html');
      return;
    }
    reply.code(404).type('text/plain; charset=utf-8').send('AtomKit API is running. Web build is not available yet. Start pnpm dev or build apps/web.');
  });

  return app;
}
