import { afterEach, describe, expect, it, vi } from 'vitest';
import { env } from '../env.js';
import {
  callChatCompletion,
  providerStatus,
  resolveRunProvider,
  toPersistedProviderOverride,
  type ResolvedProvider,
} from './provider-service.js';

const originalEnv = { ...env };

afterEach(() => {
  Object.assign(env, originalEnv);
});

describe('resolveRunProvider credential scope', () => {
  it('does not send a server provider key to a caller-overridden origin', () => {
    Object.assign(env, {
      modelProvider: 'ark-agent-plan',
      arkApiKey: 'server-ark-secret-value',
      arkBaseUrl: 'https://ark.example.test/api/plan/v3',
      providerAllowBrowserKey: true,
      providerAllowCustomBaseUrl: false,
    });

    const provider = resolveRunProvider({
      kind: 'openai-compatible',
      baseUrl: 'http://127.0.0.1:9/v1',
      model: 'caller-model',
    });

    expect(provider.apiKey).toBeUndefined();
    expect(provider.source).toBe('fallback');
    expect(provider.baseUrl).toBe('http://127.0.0.1:9/v1');
  });

  it('does not report an inherited server key in status for a changed origin', () => {
    Object.assign(env, {
      modelProvider: 'ark-agent-plan',
      arkApiKey: 'server-ark-secret-value',
      arkBaseUrl: 'https://ark.example.test/api/plan/v3',
      providerAllowBrowserKey: true,
      providerAllowCustomBaseUrl: false,
    });

    const status = providerStatus({
      kind: 'openai-compatible',
      baseUrl: 'http://127.0.0.1:9/v1',
      model: 'caller-model',
    });

    expect(status.keyConfigured).toBe(false);
    expect(status.keyHint).toBeUndefined();
    expect(status.source).toBe('fallback');
    expect(status.kind).toBe('deterministic');
    expect(status.orchestrationMode).toBe('multi-agent-local');
  });

  it('inherits the server key for a same-provider model-only override', () => {
    Object.assign(env, {
      modelProvider: 'ark-agent-plan',
      arkApiKey: 'server-ark-secret-value',
      arkBaseUrl: 'https://ark.example.test/api/plan/v3',
      arkModel: 'ark-code-latest',
    });

    const provider = resolveRunProvider({ model: 'ark-code-review' });

    expect(provider.kind).toBe('ark-agent-plan');
    expect(provider.baseUrl).toBe('https://ark.example.test/api/plan/v3');
    expect(provider.model).toBe('ark-code-review');
    expect(provider.apiKey).toBe('server-ark-secret-value');
    expect(provider.source).toBe('env');
  });

  it('still uses an explicit BYOK key for a caller-controlled origin', () => {
    Object.assign(env, {
      modelProvider: 'ark-agent-plan',
      arkApiKey: 'server-ark-secret-value',
      arkBaseUrl: 'https://ark.example.test/api/plan/v3',
      providerAllowBrowserKey: true,
    });

    const provider = resolveRunProvider({
      baseUrl: 'http://127.0.0.1:9/v1',
      apiKey: 'caller-byok-secret-value',
    });

    expect(provider.apiKey).toBe('caller-byok-secret-value');
    expect(provider.source).toBe('run-override');
  });

  it('rejects credentials embedded in a provider base URL before persistence', () => {
    expect(() => toPersistedProviderOverride({
      baseUrl: 'https://ark.cn-beijing.volces.com/api/plan/v3?api_key=url-query-secret',
      apiKey: 'field-secret-value',
    }, 'project:url-secret-test')).toThrow('query parameters');

    expect(() => toPersistedProviderOverride({
      baseUrl: 'https://user:url-userinfo-secret@ark.cn-beijing.volces.com/api/plan/v3',
    }, 'project:url-secret-test')).toThrow('userinfo credentials');
  });

  it('normalizes a safe loopback base URL and keeps the raw key out of persisted override', () => {
    Object.assign(env, {
      providerAllowBrowserKey: true,
      providerAllowLoopbackBaseUrl: true,
    });

    const persisted = toPersistedProviderOverride({
      baseUrl: 'http://127.0.0.1:9/v1/',
      apiKey: 'caller-byok-secret-value',
    }, 'project:normalize-test');

    expect(persisted).toBeDefined();
    if (!persisted) throw new Error('Expected persisted provider override');
    expect(persisted.baseUrl).toBe('http://127.0.0.1:9/v1');
    expect(persisted).not.toHaveProperty('apiKey');
    expect(persisted.credentialId).toMatch(/^cred_/);
  });

  it('can disable loopback provider origins for production deployments', () => {
    Object.assign(env, {
      nodeEnv: 'production',
      providerAllowLoopbackBaseUrl: false,
      providerAllowCustomBaseUrl: false,
    });

    expect(() => resolveRunProvider({ baseUrl: 'http://127.0.0.1:9/v1' }))
      .toThrow('Loopback provider base URLs are disabled');
  });
});

describe('callChatCompletion reasoning control mapping', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function arkProvider(overrides: Partial<ResolvedProvider> = {}): ResolvedProvider {
    return {
      id: 'ark-agent-plan',
      kind: 'ark-agent-plan',
      protocol: 'openai',
      label: 'Volcengine Ark · Agent Plan',
      baseUrl: 'https://ark.cn-beijing.volces.com/api/plan/v3',
      model: 'ark-code-latest',
      apiKey: 'ark-test-secret',
      source: 'env',
      capabilities: { chat: true, structuredJson: true, toolCalling: true, usage: true },
      ...overrides,
    };
  }

  function stubJsonFetch(): ReturnType<typeof vi.fn<typeof fetch>> {
    const fetchMock = vi.fn<typeof fetch>(async () => new Response(
      JSON.stringify({
        choices: [{ message: { content: 'ok' }, finish_reason: 'stop' }],
        model: 'ark-code-latest',
        usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
      }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    ));
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
  }

  it('maps disableReasoning to the Ark thinking-disabled request field', async () => {
    const fetchMock = stubJsonFetch();

    await callChatCompletion(arkProvider(), {
      messages: [{ role: 'user', content: 'Reply with ok' }],
      maxTokens: 64,
      disableReasoning: true,
    });

    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(String(url)).toContain('/chat/completions');
    const body = JSON.parse(String(init?.body));
    expect(body.thinking).toEqual({ type: 'disabled' });
  });

  it('does not send vendor thinking fields to a non-Ark OpenAI-compatible provider', async () => {
    const fetchMock = stubJsonFetch();

    await callChatCompletion(arkProvider({
      kind: 'openai-compatible',
      baseUrl: 'https://api.openai.com/v1',
      model: 'gpt-test',
    }), {
      messages: [{ role: 'user', content: 'Reply with ok' }],
      maxTokens: 64,
      disableReasoning: true,
    });

    const [, init] = fetchMock.mock.calls[0]!;
    const body = JSON.parse(String(init?.body));
    expect(body.thinking).toBeUndefined();
  });

  it('omits the thinking switch by default even for Ark', async () => {
    const fetchMock = stubJsonFetch();

    await callChatCompletion(arkProvider(), {
      messages: [{ role: 'user', content: 'Reply with ok' }],
      maxTokens: 64,
    });

    const [, init] = fetchMock.mock.calls[0]!;
    const body = JSON.parse(String(init?.body));
    expect(body.thinking).toBeUndefined();
  });
});
