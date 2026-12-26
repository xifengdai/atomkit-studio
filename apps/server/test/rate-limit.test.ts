import { afterEach, describe, expect, it } from 'vitest';
import Fastify, { type FastifyInstance } from 'fastify';
import { registerRateLimit } from '../src/plugins/rate-limit.js';

describe('API rate-limit plugin', () => {
  let app: FastifyInstance | undefined;

  afterEach(async () => {
    await app?.close();
    app = undefined;
  });

  it('counts only /api requests and rejects calls over the configured maximum', async () => {
    app = Fastify();
    await registerRateLimit(app, { max: 2 });

    app.get('/api/ping', async () => ({ ok: true }));
    app.get('/public/page', async () => ({ ok: true }));
    await app.ready();

    const first = await app.inject({ method: 'GET', url: '/api/ping' });
    const second = await app.inject({ method: 'GET', url: '/api/ping' });
    const third = await app.inject({ method: 'GET', url: '/api/ping' });
    const publicPage = await app.inject({ method: 'GET', url: '/public/page' });

    expect(first.statusCode).toBe(200);
    expect(first.headers['x-ratelimit-limit']).toBe('2');
    expect(first.headers['x-ratelimit-remaining']).toBe('1');
    expect(second.statusCode).toBe(200);
    expect(second.headers['x-ratelimit-remaining']).toBe('0');

    expect(third.statusCode).toBe(429);
    expect(third.headers['retry-after']).toBeTruthy();
    expect(third.json()).toMatchObject({
      statusCode: 429,
      error: 'Too Many Requests',
      message: expect.stringContaining('Too many API requests'),
    });

    expect(publicPage.statusCode).toBe(200);
  });
});
