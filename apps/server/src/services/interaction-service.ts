import type { AgentInteractionDTO } from '@atomkit/shared';
import { prisma } from '../db.js';
import { AppError } from '../app-error.js';
import { interactionToDTO } from '../serializers.js';

export async function listInteractions(projectId: string): Promise<AgentInteractionDTO[]> {
  const rows = await prisma.agentInteraction.findMany({ where: { projectId }, orderBy: { createdAt: 'desc' }, take: 50 });
  return rows.map(interactionToDTO);
}

export async function createQuestion(input: {
  projectId: string;
  runId?: string;
  title: string;
  prompt: string;
  options?: Array<{ id: string; label: string; description?: string }>;
  createdByAgent?: string;
}): Promise<AgentInteractionDTO> {
  const row = await prisma.agentInteraction.create({
    data: {
      projectId: input.projectId,
      runId: input.runId ?? null,
      kind: 'question',
      status: 'pending',
      title: input.title,
      prompt: input.prompt,
      optionsJson: input.options ? JSON.stringify(input.options) : null,
      createdByAgent: input.createdByAgent ?? 'emma',
    },
  });
  return interactionToDTO(row);
}

interface InteractionAnswerInput {
  questionId?: string;
  value?: unknown;
}

interface RespondToInteractionInput {
  responseText?: string;
  optionId?: string;
  response?: unknown;
  answers?: InteractionAnswerInput[];
}

function answerToText(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) return value.map(answerToText).filter(Boolean).join(', ');
  return '';
}

export interface RespondToInteractionResult {
  interaction: AgentInteractionDTO;
  newlyAnswered: boolean;
}

export async function respondToInteraction(
  projectId: string,
  interactionId: string,
  response: RespondToInteractionInput,
): Promise<RespondToInteractionResult> {
  const row = await prisma.agentInteraction.findFirst({ where: { id: interactionId, projectId } });
  if (!row) throw AppError.notFound('interaction_not_found', 'Question or interaction not found.');
  if (row.status === 'answered') {
    return { interaction: interactionToDTO(row), newlyAnswered: false };
  }

  const answers = Array.isArray(response.answers) ? response.answers : undefined;
  const firstAnswerValue = answers?.map((answer) => answer?.value).find((value) => value !== undefined && value !== null && value !== '');
  let responseText = response.responseText?.trim() || answerToText(firstAnswerValue);
  let selectedOptionId = response.optionId;
  let responsePayload: unknown = response.response;

  if (!selectedOptionId && firstAnswerValue !== undefined && row.optionsJson) {
    const candidate = answerToText(firstAnswerValue);
    const options = JSON.parse(row.optionsJson) as Array<{ id: string; label: string }>;
    selectedOptionId = options.find((option) => option.id === candidate || option.label === candidate)?.id;
  }

  if (selectedOptionId && row.optionsJson) {
    const options = JSON.parse(row.optionsJson) as Array<{ id: string; label: string }>;
    const option = options.find((item) => item.id === selectedOptionId);
    if (!option) throw AppError.badRequest('invalid_option', 'Selected option is not valid.');
    responseText = option.label;
    responsePayload = {
      optionId: option.id,
      label: option.label,
      answers: answers ?? [{ questionId: 'optionId', value: option.id }],
      ...(typeof response.response === 'object' && response.response ? response.response : {}),
    };
  } else if (answers && responsePayload === undefined) {
    responsePayload = { answers };
  }

  if (!responseText && responsePayload === undefined) {
    throw AppError.badRequest('response_required', 'A text response or option selection is required.');
  }

  const answeredAt = new Date();
  const claim = await prisma.agentInteraction.updateMany({
    where: { id: row.id, projectId, status: 'pending' },
    data: {
      status: 'answered',
      responseText: responseText || null,
      responseJson: responsePayload === undefined ? null : JSON.stringify(responsePayload),
      answeredAt,
    },
  });

  const updated = await prisma.agentInteraction.findUniqueOrThrow({ where: { id: row.id } });
  return {
    interaction: interactionToDTO(updated),
    newlyAnswered: claim.count === 1,
  };
}
