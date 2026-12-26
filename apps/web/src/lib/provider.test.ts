import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  providerEffectiveEngine,
  providerEffectiveLabel,
  providerUsesLocalAgents,
  runEffectiveEngine,
  runEffectiveLabel,
  runHasConfiguredRemoteProvider,
  runIsSingleAgent,
  runUsesLocalAgents,
  runUsesOfflineEngine,
} from './provider';
import { setLanguage } from '../i18n/store';
import type { ProviderStatus, Run } from './types';

// These cases pin the English display-label contract of the provider helpers;
// the node test environment defaults to zh-CN, so switch explicitly.
beforeEach(() => setLanguage('en'));
afterEach(() => setLanguage('zh-CN'));

function provider(overrides: Partial<ProviderStatus>): ProviderStatus {
  return {
    activeProviderId: 'deterministic',
    kind: 'deterministic',
    label: 'Deterministic',
    protocol: 'local',
    source: 'fallback',
    baseUrl: 'local://deterministic',
    model: 'deterministic-local',
    keyConfigured: false,
    multiAgentMode: 'auto',
    capabilities: { chat: true, structuredJson: true, toolCalling: true, usage: false },
    ...overrides,
  };
}

describe('provider honesty helpers', () => {
  it('uses explicit orchestration mode when the server provides it', () => {
    const local = provider({
      kind: 'ark-agent-plan',
      label: 'Volcengine Ark Agent Plan',
      keyConfigured: true,
      multiAgentMode: 'deterministic',
      orchestrationMode: 'multi-agent-local',
    });

    expect(providerUsesLocalAgents(local)).toBe(true);
    expect(providerEffectiveEngine(local)).toBe('multi-agent-local');
    expect(providerEffectiveLabel(local)).toBe('Local Rule Agents');
  });

  it('recognizes a real remote orchestration mode', () => {
    const real = provider({
      kind: 'ark-agent-plan',
      label: 'Volcengine Ark Agent Plan',
      keyConfigured: true,
      multiAgentMode: 'real',
      orchestrationMode: 'multi-agent-real',
    });

    expect(providerUsesLocalAgents(real)).toBe(false);
    expect(providerEffectiveLabel(real)).toBe('Volcengine Ark Agent Plan');
  });

  it('falls back to key and kind when orchestration mode is absent', () => {
    expect(providerUsesLocalAgents(provider({ kind: 'ark-agent-plan', keyConfigured: false }))).toBe(true);
    expect(providerUsesLocalAgents(provider({ kind: 'ark-agent-plan', keyConfigured: true }))).toBe(false);
  });

  it('distinguishes run execution from configured provider metadata', () => {
    const localRun: Run = {
      id: 'run-local',
      status: 'succeeded',
      orchestrationMode: 'multi-agent-local',
      provider: 'ark-agent-plan',
      providerId: 'ark-agent-plan',
      model: 'ark-code-latest',
    };

    expect(runUsesLocalAgents(localRun)).toBe(true);
    expect(runHasConfiguredRemoteProvider(localRun)).toBe(true);
    expect(runUsesLocalAgents({ id: 'run-legacy', status: 'succeeded', generatorMode: 'deterministic' })).toBe(true);
    expect(runUsesLocalAgents({ id: 'run-real', status: 'running', orchestrationMode: 'multi-agent-real' })).toBe(false);
  });

  it('does not call fallback provider metadata a configured remote provider', () => {
    const fallbackRun: Run = {
      id: 'run-fallback',
      status: 'succeeded',
      orchestrationMode: 'multi-agent-local',
      provider: 'ark-agent-plan',
      providerId: 'ark-agent-plan',
      providerSource: 'fallback',
      model: 'ark-code-latest',
    };

    expect(runHasConfiguredRemoteProvider(fallbackRun)).toBe(false);
    expect(runUsesOfflineEngine(fallbackRun)).toBe(true);
    expect(runEffectiveLabel(fallbackRun)).toBe('Local Rule Agents');
  });

  it('labels the persisted solo fast path as single-agent', () => {
    const soloRun: Run = {
      id: 'run-solo',
      status: 'succeeded',
      orchestrationMode: 'single-agent',
      provider: 'ark-agent-plan',
      providerId: 'ark-agent-plan',
      providerSource: 'fallback',
      model: 'ark-code-latest',
    };

    expect(runIsSingleAgent(soloRun)).toBe(true);
    expect(runUsesLocalAgents(soloRun)).toBe(false);
    expect(runUsesOfflineEngine(soloRun)).toBe(true);
    expect(runEffectiveEngine(soloRun)).toBe('single-agent');
    expect(runEffectiveLabel(soloRun)).toBe('Single Agent');
  });

  it('keeps solo identity while reporting a deterministic remote fallback as offline', () => {
    const soloFallbackRun: Run = {
      id: 'run-solo-remote-fallback',
      status: 'succeeded',
      orchestrationMode: 'single-agent',
      generatorMode: 'deterministic',
      provider: 'openai-compatible',
      providerId: 'run-openai-compatible',
      providerSource: 'run-override',
      model: 'unavailable-test-model',
      error: null,
    };

    expect(runIsSingleAgent(soloFallbackRun)).toBe(true);
    expect(runUsesLocalAgents(soloFallbackRun)).toBe(false);
    expect(runHasConfiguredRemoteProvider(soloFallbackRun)).toBe(true);
    expect(runUsesOfflineEngine(soloFallbackRun)).toBe(true);
    expect(runEffectiveEngine(soloFallbackRun)).toBe('single-agent');
    expect(runEffectiveLabel(soloFallbackRun)).toBe('Single Agent');
  });
});
