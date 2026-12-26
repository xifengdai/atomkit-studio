import type { MultiAgentMode } from '@atomkit/shared';
import { prisma } from '../db.js';
import type { ResolvedProvider } from '../services/provider-service.js';
import { redactProviderError } from '../services/error-redaction.js';
import { recordAgentMessage } from './agent-recorder.js';
import { generateBrainTurn, modelBrainAvailable, type BrainTurnInput } from './model-brain.js';

type BrainTextInput = BrainTurnInput & {
  fallback: string;
  round?: number;
  topicKey?: string;
};

export class NegotiationBrain {
  private enabled: boolean;
  private disabledReason: string | null = null;

  constructor(
    private readonly runId: string,
    private readonly provider: ResolvedProvider,
    mode: MultiAgentMode,
    private readonly singleAgentRun = false,
  ) {
    this.enabled = modelBrainAvailable(provider, mode);
  }

  get orchestrationMode(): 'multi-agent-real' | 'multi-agent-local' {
    return this.enabled ? 'multi-agent-real' : 'multi-agent-local';
  }

  get modelName(): string | null {
    return this.enabled ? this.provider.model : null;
  }

  async text(input: BrainTextInput): Promise<string> {
    if (!this.enabled) return input.fallback;

    try {
      const result = await generateBrainTurn(this.provider, input);
      await this.recordUsage(result.usage);
      return result.content;
    } catch (error) {
      await this.disable(error, input.round ?? 0, input.topicKey ?? 'model-brain');
      return input.fallback;
    }
  }

  private async recordUsage(usage: { promptTokens?: number; completionTokens?: number; totalTokens?: number } | undefined): Promise<void> {
    if (!usage) return;
    await prisma.agentRun.update({
      where: { id: this.runId },
      data: {
        promptTokens: { increment: usage.promptTokens ?? 0 },
        completionTokens: { increment: usage.completionTokens ?? 0 },
        totalTokens: { increment: usage.totalTokens ?? 0 },
      },
    }).catch(() => undefined);
  }

  private async disable(error: unknown, round: number, topicKey: string): Promise<void> {
    if (!this.enabled) return;
    this.enabled = false;
    this.disabledReason = redactProviderError(error, [this.provider.apiKey]);

    const currentRun = await prisma.agentRun.findUnique({
      where: { id: this.runId },
      select: { orchestrationMode: true },
    }).catch(() => null);
    const singleAgent = this.singleAgentRun || currentRun?.orchestrationMode === 'single-agent';
    const fallbackMode = singleAgent ? 'single-agent' as const : 'multi-agent-local' as const;
    const fallbackKind = singleAgent ? 'deterministic-single-agent' : 'persistent-rule-agents';
    const fallbackMessage = singleAgent
      ? `Remote Model Brain was unavailable for the Solo Alex turn, so this run safely switched to the deterministic Alex + Validator fast path. AppSpec validation, immutable versions, events and queue completion still run. Reason: ${this.disabledReason}`
      : `Remote Model Brain was unavailable for this turn, so the run safely switched to deterministic Rule Agents. The persistent proposal, blocking critique, revision and validation protocol continues. Reason: ${this.disabledReason}`;

    await prisma.agentRun.update({
      where: { id: this.runId },
      data: {
        orchestrationMode: fallbackMode,
        generatorMode: 'deterministic',
        error: `Model Brain fallback: ${this.disabledReason}`,
      },
    }).catch(() => undefined);

    await recordAgentMessage({
      runId: this.runId,
      fromAgent: 'system',
      kind: 'system',
      round,
      topicKey,
      content: fallbackMessage,
      payload: { fallback: fallbackKind, reason: this.disabledReason },
    }).catch(() => undefined);
  }
}
