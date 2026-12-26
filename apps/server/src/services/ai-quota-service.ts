import { createHash, randomBytes } from 'node:crypto';
import { env } from '../env.js';

/**
 * In-memory fixed-window quotas for Runtime AI Assist.
 *
 * Scope: this exam demo runs as a single Node process with SQLite. Counters are
 * intentionally not persisted — a process restart resets every window. Do not
 * treat this as a distributed rate limiter for multi-instance deployments.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

interface WindowCounter {
  count: number;
  resetAt: number;
}

export interface QuotaDecision {
  allowed: boolean;
  limit: number;
  remaining: number;
  /** Whole seconds until the current window resets (0 when allowed). */
  retryAfterSeconds: number;
}

/** Process-local random salt so stored IP hashes cannot be correlated across restarts. */
const IP_HASH_SALT = randomBytes(16).toString('hex');

/** Hash a client IP with the process salt; the raw IP is never stored by the AI quota layer. */
export function hashClientIp(ip: string, salt: string = IP_HASH_SALT): string {
  return createHash('sha256').update(`${salt}:${ip}`).digest('hex');
}

export class FixedWindowQuota {
  private readonly counters = new Map<string, WindowCounter>();

  /** Consume one request from `key`'s fixed window. */
  consume(key: string, limit: number, windowMs: number, now: number = Date.now()): QuotaDecision {
    const safeLimit = Math.max(1, Math.floor(limit));
    const existing = this.counters.get(key);
    const active = existing && existing.resetAt > now
      ? existing
      : { count: 0, resetAt: now + windowMs };

    if (active.count >= safeLimit) {
      this.counters.set(key, active);
      return {
        allowed: false,
        limit: safeLimit,
        remaining: 0,
        retryAfterSeconds: Math.max(1, Math.ceil((active.resetAt - now) / 1000)),
      };
    }

    active.count += 1;
    this.counters.set(key, active);
    return {
      allowed: true,
      limit: safeLimit,
      remaining: Math.max(0, safeLimit - active.count),
      retryAfterSeconds: 0,
    };
  }

  /** Read remaining requests without consuming. */
  peek(key: string, limit: number, windowMs: number, now: number = Date.now()): number {
    const existing = this.counters.get(key);
    if (!existing || existing.resetAt <= now) return Math.max(1, Math.floor(limit));
    return Math.max(0, Math.floor(limit) - existing.count);
  }

  reset(): void {
    this.counters.clear();
  }
}

interface TokenBucket {
  tokens: number;
  resetAt: number;
}

/** Daily cumulative token budget per scope key. */
export class TokenBudgetQuota {
  private readonly buckets = new Map<string, TokenBucket>();

  remaining(key: string, limit: number, now: number = Date.now()): number {
    const bucket = this.buckets.get(key);
    if (!bucket || bucket.resetAt <= now) return limit;
    return Math.max(0, limit - bucket.tokens);
  }

  add(key: string, tokens: number, windowMs: number = DAY_MS, now: number = Date.now()): void {
    if (tokens <= 0) return;
    const bucket = this.buckets.get(key);
    const active = bucket && bucket.resetAt > now ? bucket : { tokens: 0, resetAt: now + windowMs };
    active.tokens += Math.floor(tokens);
    this.buckets.set(key, active);
  }

  reset(): void {
    this.buckets.clear();
  }
}

class AiQuotaService {
  private readonly requests = new FixedWindowQuota();
  private readonly tokens = new TokenBudgetQuota();

  consumeProjectRequest(projectId: string, now?: number): QuotaDecision {
    return this.requests.consume(`project:${projectId}`, env.aiProjectDailyRequests, DAY_MS, now);
  }

  consumePublicSiteRequest(slug: string, now?: number): QuotaDecision {
    return this.requests.consume(`public-site:${slug}`, env.aiPublicSiteDailyRequests, DAY_MS, now);
  }

  consumePublicIpRequest(ipHash: string, now?: number): QuotaDecision {
    return this.requests.consume(`public-ip:${ipHash}`, env.aiPublicIpHourlyRequests, HOUR_MS, now);
  }

  projectTokensRemaining(projectId: string, now?: number): number {
    return this.tokens.remaining(`project-tokens:${projectId}`, env.aiProjectDailyTokens, now);
  }

  addProjectTokens(projectId: string, tokens: number, now?: number): void {
    this.tokens.add(`project-tokens:${projectId}`, tokens, DAY_MS, now);
  }

  resetForTests(): void {
    this.requests.reset();
    this.tokens.reset();
  }
}

export const aiQuota = new AiQuotaService();
