import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { AppError } from '../app-error.js';
import { env } from '../env.js';

interface RateBucket {
  count: number;
  resetAt: number;
}

interface RateLimitOptions {
  max?: number;
}

const WINDOW_MS = 60_000;
const buckets = new Map<string, RateBucket>();

function cleanupExpiredBuckets(now: number): void {
  if (buckets.size < 1_000) return;
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
}

export async function registerRateLimit(
  app: FastifyInstance,
  options: RateLimitOptions = {},
): Promise<void> {
  const max = options.max ?? env.rateLimitMax;

  app.addHook('onRequest', async (request: FastifyRequest, reply: FastifyReply) => {
    if (!request.url.startsWith('/api/')) return;

    const now = Date.now();
    cleanupExpiredBuckets(now);

    const key = request.ip || 'unknown';
    const current = buckets.get(key);
    const bucket: RateBucket = current && current.resetAt > now
      ? current
      : { count: 0, resetAt: now + WINDOW_MS };

    bucket.count += 1;
    buckets.set(key, bucket);

    const remaining = Math.max(0, max - bucket.count);
    reply.header('X-RateLimit-Limit', String(max));
    reply.header('X-RateLimit-Remaining', String(remaining));
    reply.header('X-RateLimit-Reset', String(Math.ceil(bucket.resetAt / 1000)));

    if (bucket.count > max) {
      reply.header('Retry-After', String(Math.ceil((bucket.resetAt - now) / 1000)));
      throw AppError.tooMany('Too many API requests. Please wait before retrying.');
    }
  });
}
