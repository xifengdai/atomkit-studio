import type { ProviderStatus, Run } from './types';
import { translateExternal } from '../i18n/store';

export function providerUsesLocalAgents(provider: ProviderStatus | null | undefined): boolean {
  if (!provider) return false;
  if (provider.orchestrationMode) return provider.orchestrationMode === 'multi-agent-local';
  return provider.kind === 'deterministic' || !provider.keyConfigured;
}

export function providerEffectiveEngine(provider: ProviderStatus | null | undefined): string {
  if (!provider) return 'multi-agent-auto';
  return provider.orchestrationMode
    ?? (providerUsesLocalAgents(provider) ? 'multi-agent-local' : 'multi-agent-real');
}

export function providerEffectiveLabel(provider: ProviderStatus | null | undefined): string {
  if (!provider) return translateExternal('正在检测…');
  return providerUsesLocalAgents(provider) ? translateExternal('本地规则 Agent') : provider.label;
}

export function runUsesLocalAgents(run: Run | null | undefined): boolean {
  if (!run) return false;
  if (run.orchestrationMode) return run.orchestrationMode === 'multi-agent-local';
  return run.generatorMode === 'deterministic'
    || run.provider === 'deterministic'
    || run.providerId === 'deterministic';
}

export function runIsSingleAgent(run: Run | null | undefined): boolean {
  return run?.orchestrationMode === 'single-agent';
}

export function runHasConfiguredRemoteProvider(run: Run | null | undefined): boolean {
  if (!run?.provider || run.provider === 'deterministic' || run.providerId === 'deterministic') {
    return false;
  }

  // New runs persist the credential source. "fallback" means that the provider
  // preset/metadata was recorded without an actually configured API key.
  if (run.providerSource === 'fallback') return false;
  return true;
}

export function runEffectiveEngine(
  run: Run | null | undefined,
  provider?: ProviderStatus | null,
): string {
  if (run?.orchestrationMode) return run.orchestrationMode;
  if (run) {
    if (runUsesLocalAgents(run)) return 'multi-agent-local';
    if (runHasConfiguredRemoteProvider(run)) return 'multi-agent-real';
  }
  return providerEffectiveEngine(provider);
}

export function runEffectiveLabel(
  run: Run | null | undefined,
  provider?: ProviderStatus | null,
): string {
  if (run?.orchestrationMode === 'single-agent') return translateExternal('单 Agent');
  if (run && runUsesLocalAgents(run)) return translateExternal('本地规则 Agent');
  if (run && runHasConfiguredRemoteProvider(run)) {
    return run.provider ?? run.providerId ?? translateExternal('远程 Provider');
  }
  return providerEffectiveLabel(provider);
}

export function runUsesOfflineEngine(
  run: Run | null | undefined,
  provider?: ProviderStatus | null,
): boolean {
  if (run?.orchestrationMode === 'single-agent') {
    return run.generatorMode === 'deterministic' || !runHasConfiguredRemoteProvider(run);
  }
  if (run) return runUsesLocalAgents(run);
  return providerUsesLocalAgents(provider);
}
