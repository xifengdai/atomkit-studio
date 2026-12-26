import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.js';
import { prisma } from '../src/db.js';

interface ProjectRow {
  id: string;
  name: string;
  prompt: string;
  starred: boolean;
}

interface ListEnvelope {
  success: boolean;
  data: ProjectRow[];
}

describe('GET /api/projects list filtering', () => {
  let app: FastifyInstance;
  const token = `filtertest${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  let starredId = '';
  let plainId = '';
  let promptOnlyId = '';

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();

    const [starred, plain, promptOnly] = await prisma.$transaction([
      prisma.project.create({
        data: {
          name: `Filter QA ${token}`,
          prompt: `alpha prompt ${token}`,
          workingSpecJson: '{}',
          starred: true,
        },
      }),
      prisma.project.create({
        data: {
          name: `Filter QB ${token}`,
          prompt: `beta prompt ${token}`,
          workingSpecJson: '{}',
          starred: false,
        },
      }),
      prisma.project.create({
        data: {
          name: `Unrelated name ${token}`,
          prompt: `uniqueprompt${token}`,
          workingSpecJson: '{}',
          starred: false,
        },
      }),
    ]);
    starredId = starred.id;
    plainId = plain.id;
    promptOnlyId = promptOnly.id;
  });

  afterAll(async () => {
    await prisma.project.deleteMany({ where: { id: { in: [starredId, plainId, promptOnlyId] } } });
    await app.close();
    await prisma.$disconnect();
  });

  async function listProjects(url: string): Promise<ProjectRow[]> {
    const response = await app.inject({ method: 'GET', url });
    expect(response.statusCode, response.body).toBe(200);
    const payload = response.json() as ListEnvelope;
    expect(payload.success).toBe(true);
    expect(Array.isArray(payload.data)).toBe(true);
    return payload.data;
  }

  it('returns all token-matching projects without a filter', async () => {
    const rows = await listProjects(`/api/projects?q=${encodeURIComponent(token)}&pageSize=100`);
    const ids = rows.map((project) => project.id);
    expect(ids).toContain(starredId);
    expect(ids).toContain(plainId);
    expect(ids).toContain(promptOnlyId);
  });

  it('honors filter=starred together with the q search term', async () => {
    const rows = await listProjects(`/api/projects?q=${encodeURIComponent(token)}&filter=starred`);
    const ids = rows.map((project) => project.id);
    expect(ids).toContain(starredId);
    expect(ids).not.toContain(plainId);
    expect(ids).not.toContain(promptOnlyId);
    expect(rows.every((project) => project.starred === true)).toBe(true);
  });

  it('matches q against the prompt even when the project name does not contain it', async () => {
    const rows = await listProjects(`/api/projects?q=${encodeURIComponent(`uniqueprompt${token}`)}`);
    expect(rows.map((project) => project.id)).toEqual([promptOnlyId]);
  });

  it('filter=starred never returns unstarred rows', async () => {
    const rows = await listProjects('/api/projects?filter=starred&pageSize=100');
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((project) => project.starred === true)).toBe(true);
  });

  it('clamps pageSize=0 and negative values up to exactly one row', async () => {
    for (const pageSize of ['0', '-3']) {
      const rows = await listProjects(`/api/projects?q=${encodeURIComponent(token)}&pageSize=${pageSize}`);
      expect(rows).toHaveLength(1);
    }
  });

  it('falls back to the default page size for non-numeric pageSize', async () => {
    const rows = await listProjects(`/api/projects?q=${encodeURIComponent(token)}&pageSize=abc`);
    expect(rows.map((project) => project.id).sort()).toEqual([starredId, plainId, promptOnlyId].sort());
  });

  it('clamps oversized pageSize down to 100 without dropping token matches', async () => {
    const rows = await listProjects(`/api/projects?q=${encodeURIComponent(token)}&pageSize=99999`);
    expect(rows.map((project) => project.id).sort()).toEqual([starredId, plainId, promptOnlyId].sort());
  });

  it('tolerates non-string pageSize query shapes (repeated or bracket params)', async () => {
    const repeated = await listProjects(
      `/api/projects?q=${encodeURIComponent(token)}&pageSize=1&pageSize=2`,
    );
    expect(repeated.map((project) => project.id).sort()).toEqual(
      [starredId, plainId, promptOnlyId].sort(),
    );

    const bracket = await listProjects(
      `/api/projects?q=${encodeURIComponent(token)}&pageSize%5Bvalue%5D=1`,
    );
    expect(bracket.map((project) => project.id).sort()).toEqual(
      [starredId, plainId, promptOnlyId].sort(),
    );
  });
});
