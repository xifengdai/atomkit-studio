import type { FastifyInstance } from 'fastify';
import { ok } from '@atomkit/shared';
import { listAgentSkillMounts } from '../agents/agent-skills.js';

/** Read-only view of the Agent Skills pre-mounted for the agent team. */
export async function skillRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/agent-skills', async () => ok({
    source: 'anthropics/skills',
    advisory: 'Skills are mounted as prompt guidance for each agent role; skill scripts are never executed by this server.',
    agents: listAgentSkillMounts(),
  }));
}
