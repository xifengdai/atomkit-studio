const AUTH_SCHEME_PATTERN = /\b(Bearer|Basic|Digest|Token|Apikey)(\s+)[^\s"'<>,;]+/gi;
const AUTHORIZATION_HEADER_PATTERN = /\b(authorization["']?\s*[:=]\s*["']?)(?!(?:Bearer|Basic|Digest|Token|Apikey)\s)([^\s"'<>,;]+)/gi;
const XML_SECRET_PATTERN = /<\s*((?:authorization|api[_-]?key|access[_-]?token|secret(?:[_-]?(?:key|code|token))?|password|token))\b(?:\s[^<>]*)?>[^<]*<\/\s*\1\s*>/gi;
const SECRET_ASSIGNMENT_PATTERN = /\b((?:api[_-]?key|access[_-]?token|secret(?:[_-]?(?:key|code|token))?|password|passwd|token))\b(["']?\s*[:=]\s*["']?)([^\s"'`,;}&\]\[]+)/gi;
const COOKIE_HEADER_PATTERN = /\b((?:set-cookie|cookie)\s*:\s*)([^\r\n]+)/gi;
const COOKIE_PAIR_PATTERN = /(^|;)(\s*)([^=;\s]+=)[^;]*/g;
const URL_CREDENTIALS_PATTERN = /\b([a-z][a-z0-9+.-]*:\/\/)(?:[^/\s@:]+:[^/\s@]+|[^/\s@]+)@/gi;
const SENSITIVE_QUERY_KEY_PATTERN = /^(?:authorization|api[_-]?key|access[_-]?token|refresh[_-]?token|id[_-]?token|auth[_-]?token|token|secret(?:[_-]?(?:key|code|token))?|password|passwd|cookie|credential|signature|sig)$/i;
const MAX_ERROR_LENGTH = 1_200;
const LOCAL_FILE_PATH_PATTERNS: RegExp[] = [
  /\/Users\/[^\s"'<>,;）)]+/gi,
  /\/(?:private\/)?(?:tmp|var\/folders)\/[^\s"'<>,;）)]+/gi,
  /\/(?:home|root|data|app|srv|opt|mnt|media|Volumes)\/[^\s"'<>,;）)]+/gi,
  /\/(?:var\/(?:lib|data)|usr\/(?:src|local|lib))\/[^\s"'<>,;）)]+/gi,
  /[A-Za-z]:\\+[^\s"'<>,;）)]+/gi,
];

export function redactFilesystemPaths(message: string): string {
  return LOCAL_FILE_PATH_PATTERNS.reduce(
    (redacted, pattern) => redacted.replace(pattern, '[local-path]'),
    message,
  );
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function redactCookieHeader(_match: string, prefix: string, body: string): string {
  const redactedBody = body.replace(COOKIE_PAIR_PATTERN, '$1$2$3[redacted]');
  return `${prefix}${redactedBody}`;
}

export function redactRequestUrl(rawUrl: string): string {
  try {
    const url = new URL(rawUrl, 'http://request.local');
    for (const key of Array.from(url.searchParams.keys())) {
      if (SENSITIVE_QUERY_KEY_PATTERN.test(key)) url.searchParams.set(key, '[redacted]');
    }
    const query = url.searchParams.toString();
    return `${url.pathname}${query ? `?${query}` : ''}`;
  } catch {
    return redactProviderError(rawUrl);
  }
}

function errorToText(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  try {
    return JSON.stringify(error) ?? 'Unknown error';
  } catch {
    return 'Unknown error';
  }
}

export function redactProviderError(
  error: unknown,
  knownSecrets: ReadonlyArray<string | undefined | null> = [],
): string {
  let message = errorToText(error);
  const secrets = knownSecrets
    .filter((secret): secret is string => typeof secret === 'string')
    .map((secret) => secret.trim())
    .filter((secret) => secret.length >= 6)
    .sort((left, right) => right.length - left.length);

  for (const secret of secrets) {
    const literalPattern = new RegExp(escapeRegExp(secret), 'g');
    message = message.replace(literalPattern, '[redacted]');

    const encodedSecret = encodeURIComponent(secret);
    if (encodedSecret !== secret) {
      const encodedPattern = new RegExp(escapeRegExp(encodedSecret), 'g');
      message = message.replace(encodedPattern, '[redacted]');
    }
  }

  return redactFilesystemPaths(message)
    .replace(URL_CREDENTIALS_PATTERN, '$1[redacted-credentials]@')
    .replace(AUTH_SCHEME_PATTERN, '$1$2[redacted]')
    .replace(AUTHORIZATION_HEADER_PATTERN, '$1[redacted]')
    .replace(XML_SECRET_PATTERN, '<$1>[redacted]</$1>')
    .replace(SECRET_ASSIGNMENT_PATTERN, '$1$2[redacted]')
    .replace(COOKIE_HEADER_PATTERN, redactCookieHeader)
    .slice(0, MAX_ERROR_LENGTH);
}

const MAX_DETAIL_DEPTH = 6;

export function redactUnknownValue(
  value: unknown,
  knownSecrets: ReadonlyArray<string | undefined | null> = [],
  depth = 0,
  seen: WeakSet<object> = new WeakSet<object>(),
): unknown {
  if (typeof value === 'string') return redactProviderError(value, knownSecrets);
  if (value === null || typeof value !== 'object') return value;
  if (value instanceof Error) return redactProviderError(value, knownSecrets);
  if (value instanceof Date) return value.toISOString();
  if (depth >= MAX_DETAIL_DEPTH) return '[redacted depth limit]';
  if (seen.has(value)) return '[redacted circular reference]';
  seen.add(value);

  if (Array.isArray(value)) {
    return value.map((item) => redactUnknownValue(item, knownSecrets, depth + 1, seen));
  }

  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) {
    return '[redacted unsupported object]';
  }

  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [
      key,
      redactUnknownValue(item, knownSecrets, depth + 1, seen),
    ]),
  );
}
