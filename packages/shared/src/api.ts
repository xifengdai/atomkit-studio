import { z } from 'zod';
import { ProviderOverrideSchema } from './provider.js';

export interface ApiSuccess<T> {
  success: true;
  data: T;
  meta?: Record<string, unknown>;
}

export interface ApiFailure {
  success: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export type ApiResponse<T> = ApiSuccess<T> | ApiFailure;

export interface ProjectDTO {
  id: string;
  workspaceId: string;
  name: string;
  prompt: string;
  templateId: string | null;
  /** True when the caller explicitly picked a template; false means free-prompt generation. */
  templateSelected: boolean;
  teamMode: boolean;
  inputMode: 'build' | 'plan';
  slug: string | null;
  starred: boolean;
  status: string;
  currentVersionId: string | null;
  publishedSiteId: string | null;
  queuePaused: boolean;
  createdAt: string;
  updatedAt: string;
}

export const CreateProjectRequestSchema = z.object({
  prompt: z.string().min(2).max(12000),
  name: z.string().max(160).optional(),
  templateId: z.string().max(80).optional(),
  workspaceId: z.string().min(1).max(80).optional(),
  teamMode: z.boolean().optional().default(true),
  inputMode: z.enum(['build', 'plan']).optional().default('build'),
  providerOverride: ProviderOverrideSchema.optional(),
  selection: z.unknown().optional(),
  guided: z.boolean().optional(),
});
export type CreateProjectRequest = z.infer<typeof CreateProjectRequestSchema>;

export const CreateMessageRequestSchema = z.object({
  content: z.string().min(1).max(12000),
  clientMessageId: z.string().max(160).optional(),
  selection: z.unknown().optional(),
  providerOverride: ProviderOverrideSchema.optional(),
  guided: z.boolean().optional(),
});
export type CreateMessageRequest = z.infer<typeof CreateMessageRequestSchema>;

export const UpdateProjectRequestSchema = z.object({
  name: z.string().min(1).max(160).optional(),
  starred: z.boolean().optional(),
  teamMode: z.boolean().optional(),
  inputMode: z.enum(['build', 'plan']).optional(),
  queuePaused: z.boolean().optional(),
});
export type UpdateProjectRequest = z.infer<typeof UpdateProjectRequestSchema>;

export const PublishRequestSchema = z.object({
  slug: z
    .string()
    .min(3)
    .max(80)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug must be lowercase kebab-case')
    .optional(),
  title: z.string().max(180).optional(),
  description: z.string().max(1000).optional(),
  category: z.string().max(80).optional(),
  showInDiscover: z.boolean().optional(),
});
export type PublishRequest = z.infer<typeof PublishRequestSchema>;

export const RecordDataSchema = z.record(z.string(), z.unknown());
export type RecordData = z.infer<typeof RecordDataSchema>;

export function ok<T>(data: T, meta?: Record<string, unknown>): ApiSuccess<T> {
  return { success: true, data, ...(meta ? { meta } : {}) };
}

export function fail(code: string, message: string, details?: unknown): ApiFailure {
  return { success: false, error: { code, message, ...(details ? { details } : {}) } };
}
