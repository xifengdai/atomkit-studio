import type { FastifyInstance } from 'fastify';
import { PROVIDER_PRESETS, ProviderTestRequestSchema, ok } from '@atomkit/shared';
import { providerStatus, testProviderConnection } from '../services/provider-service.js';

export async function providerRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/provider/status', async () => ok(providerStatus()));
  app.get('/api/provider/presets', async () => ok(PROVIDER_PRESETS));

  app.post('/api/provider/test', async (request) => {
    const parsed = ProviderTestRequestSchema.safeParse(request.body ?? {});
    if (!parsed.success) return ok({ ok: false, message: 'Invalid provider test request.', issues: parsed.error.flatten() });
    const result = await testProviderConnection(parsed.data);
    return ok(result);
  });

  app.put('/api/settings/provider', async (request) => {
    // Admin-persisted encrypted ProviderConfig is a P1 surface. The demo uses
    // environment configuration plus short-lived request-scoped BYOK keys.
    return ok({
      persisted: false,
      status: providerStatus(),
      message: 'Use environment variables for server-wide provider credentials, or send an ephemeral providerOverride with a run.',
      received: request.body ? Object.keys(request.body as Record<string, unknown>) : [],
    });
  });
}
