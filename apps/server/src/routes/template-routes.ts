import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { generateInitialSpec, ok, parseAppSpec } from '@atomkit/shared';
import { AppError } from '../app-error.js';

const PreviewSpecRequestSchema = z.object({
  prompt: z.string().trim().min(2).max(12_000),
  name: z.string().trim().max(160).optional(),
  templateId: z.string().trim().min(1).max(80).optional(),
});

/**
 * Stateless template preview: turns a starter template's seed prompt into the
 * same validated AppSpec the project-creation pipeline uses, WITHOUT creating
 * a Project/Run. Lets /templates/:templateId render a real interactive preview
 * and be opened directly from the browser or shared by URL.
 */
export async function templateRoutes(app: FastifyInstance): Promise<void> {
  app.post('/api/templates/preview-spec', async (request) => {
    const parsed = PreviewSpecRequestSchema.safeParse(request.body);
    if (!parsed.success) throw AppError.badRequest('validation_error', 'Invalid template preview request.', parsed.error.flatten());
    const { spec } = generateInitialSpec(parsed.data);
    parseAppSpec(spec);
    return ok({ spec });
  });
}
