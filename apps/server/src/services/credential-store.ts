import { randomUUID } from 'node:crypto';
import { env } from '../env.js';

interface EphemeralCredential {
  apiKey: string;
  scope: string;
  expiresAt: number;
}

const credentials = new Map<string, EphemeralCredential>();

function purgeExpired(now: number = Date.now()): void {
  for (const [credentialId, credential] of credentials) {
    if (credential.expiresAt <= now) credentials.delete(credentialId);
  }
}

export function storeEphemeralCredential(
  apiKey: string,
  scope: string,
  ttlMs: number = env.providerCredentialTtlMs,
): string {
  purgeExpired();
  const credentialId = `cred_${randomUUID()}`;
  credentials.set(credentialId, {
    apiKey,
    scope,
    expiresAt: Date.now() + Math.max(1_000, ttlMs),
  });
  return credentialId;
}

export function readEphemeralCredential(credentialId: unknown, scope: string): string | undefined {
  if (typeof credentialId !== 'string' || !credentialId.startsWith('cred_')) return undefined;

  const credential = credentials.get(credentialId);
  if (!credential) return undefined;

  if (credential.expiresAt <= Date.now()) {
    credentials.delete(credentialId);
    return undefined;
  }

  if (credential.scope !== scope) return undefined;
  return credential.apiKey;
}
