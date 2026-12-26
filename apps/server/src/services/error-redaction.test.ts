import { describe, expect, it } from 'vitest';
import { redactProviderError, redactRequestUrl, redactUnknownValue } from './error-redaction.js';

describe('redactProviderError', () => {
  it('removes a known literal key even when an upstream error echoes it in prose', () => {
    const secret = 'sk-test-literal-secret-123456';
    const message = `Provider returned 401: Incorrect API key provided: ${secret}.`;

    const redacted = redactProviderError(new Error(message), [secret]);

    expect(redacted).not.toContain(secret);
    expect(redacted).toContain('[redacted]');
  });

  it('masks bearer tokens and key assignments without a known secret', () => {
    const bearerRedacted = redactProviderError('request failed: Bearer abc.def-ghi_jkl');
    const assignmentRedacted = redactProviderError(
      'request failed: Authorization: Bearer abc.def-ghi_jkl and api_key=abc123secret',
    );

    expect(bearerRedacted).toContain('Bearer [redacted]');
    expect(assignmentRedacted).toContain('api_key=[redacted]');
    expect(assignmentRedacted).not.toContain('abc.def-ghi_jkl');
    expect(assignmentRedacted).not.toContain('abc123secret');
  });

  it('redacts URL-encoded known secrets and caps persisted message length', () => {
    const secret = 'secret with spaces/&=';
    const encoded = encodeURIComponent(secret);
    const redacted = redactProviderError(`https://provider.example/error?key=${encoded}`, [secret]);

    expect(redacted).not.toContain(encoded);
    expect(redacted.length).toBeLessThanOrEqual(1200);
  });

  it('redacts secrets nested in error details without mutating the input', () => {
    const details = {
      formErrors: ['authorization: Bearer abc.def-ghi_jkl'],
      fieldErrors: {
        apiKey: ['api_key=abc123secret'],
        nested: [{ hint: 'known server-ark-secret-value leaked' }],
      },
    };

    const redacted = redactUnknownValue(details, ['server-ark-secret-value']) as typeof details;

    expect(redacted.formErrors[0]).toContain('Bearer [redacted]');
    expect(redacted.fieldErrors.apiKey[0]).toBe('api_key=[redacted]');
    expect(redacted.fieldErrors.nested[0].hint).not.toContain('server-ark-secret-value');
    expect(details.fieldErrors.apiKey[0]).toBe('api_key=abc123secret');
  });

  it('leaves ordinary validation prose intact when no structured secret separator exists', () => {
    const message = redactProviderError(
      'Password is required. Secret Code is required. Please enter your password to continue.',
    );

    expect(message).toBe(
      'Password is required. Secret Code is required. Please enter your password to continue.',
    );
  });

  it('masks bare authorization headers without double replacement artifacts', () => {
    expect(redactProviderError('authorization: bare-header-secret')).toBe('authorization: [redacted]');
    expect(redactProviderError('authorization=bare-assignment-secret')).toBe('authorization=[redacted]');
    expect(redactProviderError('"authorization": "json-header-secret"')).toBe('"authorization": "[redacted]"');
  });

  it('masks XML, cookie, URL-userinfo and broad bearer charset leaks', () => {
    const message = redactProviderError([
      'authorization: Bearer sk-prefix|SECRET_SUFFIX_99',
      '<apiKey>xml-secret-value</apiKey>',
      'cookie: session=cookie-secret-value',
      'https://user:url-secret-value@provider.example/v1',
    ].join('\n'));

    expect(message).toContain('Bearer [redacted]');
    expect(message).not.toContain('SECRET_SUFFIX_99');
    expect(message).toContain('<apiKey>[redacted]</apiKey>');
    expect(message).not.toContain('xml-secret-value');
    expect(message).toContain('session=[redacted]');
    expect(message).not.toContain('cookie-secret-value');
    expect(message).toContain('https://[redacted-credentials]@provider.example');
    expect(message).not.toContain('url-secret-value');
  });

  it('masks every semicolon-separated cookie pair, not only the first one', () => {
    const message = redactProviderError('Cookie: a=1; session=SECRETMARK99; b=2');

    expect(message).toBe('Cookie: a=[redacted]; session=[redacted]; b=[redacted]');
    expect(message).not.toContain('SECRETMARK99');
  });

  it('redacts local filesystem paths from persisted provider and runtime errors', () => {
    const message = redactProviderError(
      "ENOENT: no such file or directory, open '/Users/demo/workspace/project/.env' and /private/tmp/atomkit.db-wal",
    );

    expect(message).toContain('[local-path]');
    expect(message).not.toContain('/Users/demo');
    expect(message).not.toContain('/private/tmp/atomkit');
  });

  it('redacts Linux and JSON-escaped Windows user paths', () => {
    const message = redactProviderError(
      [
        'sqlite error at /home/demo/apps/server/prisma/dev.db',
        'volume mounted at /app/data/atomkit.db',
        '{"message":"cannot read C:\\\\Users\\\\demo\\\\project\\\\.env"}',
      ].join('\n'),
    );

    expect(message).not.toContain('/home/demo');
    expect(message).not.toContain('/app/data');
    expect(message).not.toContain('C:\\Users\\demo');
    expect(message).not.toContain('C:\\\\Users\\\\demo');
    expect(message.match(/\[local-path\]/g)?.length).toBeGreaterThanOrEqual(3);
  });

  it('redacts container data, root-home and mounted-volume paths', () => {
    const message = redactProviderError(
      [
        'sqlite CantOpen failed for /data/atomkit.db-wal',
        'prisma engine cache at /root/.cache/prisma/libquery_engine.so.node',
        'mounted secret under /mnt/secure/project/.env',
        'macOS volume at /Volumes/Data/workspace/dev.db',
      ].join('\n'),
    );

    expect(message).not.toContain('/data/atomkit.db');
    expect(message).not.toContain('/root/.cache');
    expect(message).not.toContain('/mnt/secure');
    expect(message).not.toContain('/Volumes/Data');
    expect(message.match(/\[local-path\]/g)?.length).toBeGreaterThanOrEqual(4);
  });

  it('redacts sensitive request URL query parameters while preserving ordinary parameters', () => {
    const safeRelativeUrl = redactRequestUrl('/api/runs?afterSequence=12&token=url-token-secret');
    const safeAbsoluteUrl = redactRequestUrl(
      'https://user:url-pass-secret@provider.example/v1?api_key=url-key-secret',
    );

    expect(safeRelativeUrl).toContain('afterSequence=12');
    expect(safeRelativeUrl).toMatch(/token=.*redacted/);
    expect(safeRelativeUrl).not.toContain('url-token-secret');
    expect(safeAbsoluteUrl).toContain('/v1?');
    expect(safeAbsoluteUrl).toMatch(/api_key=.*redacted/);
    expect(safeAbsoluteUrl).not.toContain('url-key-secret');
    expect(safeAbsoluteUrl).not.toContain('url-pass-secret');
    expect(safeAbsoluteUrl).not.toContain('provider.example');
  });
});
