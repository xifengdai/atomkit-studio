import { describe, expect, it } from 'vitest';
import { FixedWindowQuota, TokenBudgetQuota, hashClientIp } from './ai-quota-service.js';

describe('FixedWindowQuota', () => {
  it('allows until the limit and then reports retryAfter seconds', () => {
    const quota = new FixedWindowQuota();
    const start = 1_000_000;
    const first = quota.consume('k', 2, 60_000, start);
    expect(first.allowed).toBe(true);
    expect(first.remaining).toBe(1);

    const second = quota.consume('k', 2, 60_000, start + 10);
    expect(second.remaining).toBe(0);

    const blocked = quota.consume('k', 2, 60_000, start + 20);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(50);
  });

  it('resets after the window elapses', () => {
    const quota = new FixedWindowQuota();
    const start = 0;
    quota.consume('k', 1, 1000, start);
    expect(quota.consume('k', 1, 1000, start + 500).allowed).toBe(false);
    expect(quota.consume('k', 1, 1000, start + 1001).allowed).toBe(true);
  });

  it('keeps keys independent', () => {
    const quota = new FixedWindowQuota();
    expect(quota.consume('a', 1, 1000).allowed).toBe(true);
    expect(quota.consume('b', 1, 1000).allowed).toBe(true);
    expect(quota.consume('a', 1, 1000).allowed).toBe(false);
    expect(quota.consume('b', 1, 1000).allowed).toBe(false);
  });
});

describe('TokenBudgetQuota', () => {
  it('accumulates tokens and reports remaining budget', () => {
    const budget = new TokenBudgetQuota();
    expect(budget.remaining('p', 100)).toBe(100);
    budget.add('p', 30);
    budget.add('p', 25);
    expect(budget.remaining('p', 100)).toBe(45);
  });

  it('expires with the window', () => {
    const budget = new TokenBudgetQuota();
    budget.add('p', 90, 1000, 0);
    expect(budget.remaining('p', 100, 500)).toBe(10);
    expect(budget.remaining('p', 100, 1001)).toBe(100);
  });
});

describe('hashClientIp', () => {
  it('returns a salted sha256 hex digest that does not contain the raw IP', () => {
    const hash = hashClientIp('203.0.113.7', 'fixed-salt');
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).not.toContain('203.0.113.7');
    expect(hashClientIp('203.0.113.7', 'fixed-salt')).toBe(hash);
    expect(hashClientIp('203.0.113.8', 'fixed-salt')).not.toBe(hash);
  });
});
