import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.js';
import { prisma } from '../src/db.js';

type Envelope<T = unknown> = { success: boolean; data?: T };

describe('agent skill mounts API', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  it('lists pre-mounted skills for every agent, including frontend-design for Alex', async () => {
    const response = await app.inject({ method: 'GET', url: '/api/agent-skills' });
    expect(response.statusCode).toBe(200);
    const payload = response.json() as Envelope<{
      source: string;
      agents: Array<{ agent: string; displayName: string; skills: Array<{ id: string; installed: boolean; description: string }> }>;
    }>;
    expect(payload.data?.source).toBe('anthropics/skills');
    const agents = payload.data?.agents ?? [];
    expect(agents.map((entry) => entry.agent)).toEqual(['mike', 'emma', 'bob', 'alex', 'validator']);
    for (const entry of agents) expect(entry.skills.length).toBeGreaterThan(0);

    const alex = agents.find((entry) => entry.agent === 'alex');
    const frontend = alex?.skills.find((skill) => skill.id === 'frontend-design');
    expect(frontend?.installed).toBe(true);
    expect(frontend?.description.toLowerCase()).toContain('visual design');
    expect(agents.find((entry) => entry.agent === 'mike')?.skills.map((skill) => skill.id)).toEqual(['internal-comms']);
    expect(agents.find((entry) => entry.agent === 'validator')?.skills.map((skill) => skill.id)).toEqual(['webapp-testing']);
  });
});
