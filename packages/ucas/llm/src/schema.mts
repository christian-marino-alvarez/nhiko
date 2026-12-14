import { z } from 'zod';
import {
  hasPromptOrStream,
  isReadableStreamLike,
} from './helpers.mjs';
export const llmStatusSchema = z.enum([
  'not-available',
  'available',
  'downloading',
  'ready',
  'inferring',
  'streaming',
  'error',
]);
export const llmProviderSchema = z.enum(['local', 'remote']);
export const llmDriverSchema = z.enum(['prompt-api', 'gemini']);
export const llmRoutingPolicySchema = z.enum([
  'auto',
  'local-only',
  'local-first',
  'remote-first',
  'remote-only',
]);
export const llmIntentSchema = z.enum([
  'auto',
  'fast',
  'conversational',
  'reasoning',
  'tooling',
  'private',
]);
export const llmThinkingLevelSchema = z.enum(['MINIMAL', 'LOW', 'MEDIUM', 'HIGH']);
export const llmSuitabilityScoreSchema = z.enum([
  'ideal',
  'adequate',
  'insufficient',
  'unsupported',
]);
export const llmPromptApiAvailabilitySchema = z.enum([
  'readily',
  'after-download',
  'no',
]);
export const llmRecommendationSchema = z.enum([
  'prompt-api',
  'remote-fallback',
]);

export const llmSuitabilitySchema = z.object({
  score: llmSuitabilityScoreSchema,
  isLocalFeasible: z.boolean(),
  promptApiStatus: llmPromptApiAvailabilitySchema,
  hasWebGpu: z.boolean(),
  ramGb: z.number(),
  freeStorageMb: z.number(),
  recommendation: llmRecommendationSchema,
});

export const llmToolDefinitionSchema = z.object({
  name: z.string().min(1),
  description: z.string(),
  inputSchema: z.record(z.string(), z.unknown()).optional(),
  parameters: z.record(z.string(), z.unknown()).optional(),
});

export const llmTokenUsageSchema = z.object({
  promptTokens: z.number().optional(),
  completionTokens: z.number().optional(),
  totalTokens: z.number().optional(),
  tokensLeft: z.number().optional(),
});

export const llmErrorDetailSchema = z.object({
  operation: z.string(),
  message: z.string(),
  code: z.string().optional(),
});

export const llmInitialMessageSchema = z.object({
  role: z.enum(['system', 'user', 'assistant']),
  content: z.string().min(1),
});

export const llmConfigurePayloadSchema = z.object({
  provider: llmProviderSchema.optional(),
  driver: llmDriverSchema.optional(),
  policy: llmRoutingPolicySchema.optional(),
  model: z.string().optional(),
  apiKey: z.string().optional(),
  endpoint: z.string().url().optional(),
  systemInstruction: z.string().optional(),
  initialPrompts: z.array(llmInitialMessageSchema).optional(),
  seedPrompts: z.array(llmInitialMessageSchema).optional(),
  language: z.string().optional(),
  temperature: z.number().min(0).max(2).optional(),
  topK: z.number().positive().optional(),
  thinkingLevel: llmThinkingLevelSchema.optional(),
  isolatedBridge: z.boolean().optional(),
});

export const llmAvailablePayloadSchema = z.object({
  driver: llmDriverSchema.optional(),
  checkHardware: z.boolean().optional(),
});

export const llmDownloadPayloadSchema = z.object({
  model: z.string().optional(),
});

export const llmCreateSessionPayloadSchema = z.object({
  policy: llmRoutingPolicySchema.optional(),
  systemInstruction: z.string().optional(),
  initialPrompts: z.array(llmInitialMessageSchema).optional(),
  seedPrompts: z.array(llmInitialMessageSchema).optional(),
  language: z.string().optional(),
  temperature: z.number().min(0).max(2).optional(),
  topK: z.number().positive().optional(),
  force: z.boolean().optional(),
  cloneFromBase: z.boolean().optional(),
  resetBase: z.boolean().optional(),
  isolatedBridge: z.boolean().optional(),
});

export const llmInferPayloadSchema = z.object({
  prompt: z.string().min(1),
  intent: llmIntentSchema.optional(),
  systemInstruction: z.string().optional(),
  initialPrompts: z.array(llmInitialMessageSchema).optional(),
  seedPrompts: z.array(llmInitialMessageSchema).optional(),
  language: z.string().optional(),
  tools: z.array(llmToolDefinitionSchema).optional(),
  temperature: z.number().min(0).max(2).optional(),
  topK: z.number().positive().optional(),
  thinkingLevel: llmThinkingLevelSchema.optional(),
  maxTokens: z.number().positive().optional(),
  responseConstraint: z.record(z.string(), z.unknown()).optional(),
  omitResponseConstraintInput: z.boolean().optional(),
  useFreshClone: z.boolean().optional(),
  adoptDraftClone: z.boolean().optional(),
  isolatedBridge: z.boolean().optional(),
  imageDataUrl: z.string().optional(),
});

export const llmStreamPayloadSchema = z
  .object({
    prompt: z.string().optional(),
    fallbackPrompt: z.string().optional(),
    historyContent: z.string().optional(),
    stream: z
      .custom<ReadableStream<unknown>>(
        isReadableStreamLike,
        { message: 'Must be a ReadableStream instance' },
      )
      .optional(),
    intent: llmIntentSchema.optional(),
    systemInstruction: z.string().optional(),
    initialPrompts: z.array(llmInitialMessageSchema).optional(),
    seedPrompts: z.array(llmInitialMessageSchema).optional(),
    language: z.string().optional(),
    tools: z.array(llmToolDefinitionSchema).optional(),
    temperature: z.number().min(0).max(2).optional(),
    topK: z.number().positive().optional(),
    thinkingLevel: llmThinkingLevelSchema.optional(),
    maxTokens: z.number().positive().optional(),
    responseConstraint: z.record(z.string(), z.unknown()).optional(),
    omitResponseConstraintInput: z.boolean().optional(),
    useFreshClone: z.boolean().optional(),
    adoptDraftClone: z.boolean().optional(),
    imageDataUrl: z.string().optional(),
    emitFields: z.boolean().optional(),
    emitItemKeys: z.array(z.string().min(1)).optional(),
  })
  .refine(hasPromptOrStream, {
    message: 'Must provide prompt or stream',
  });

export const llmAppendPayloadSchema = z.object({
  role: z.enum(['user', 'assistant', 'system']),
  content: z.string(),
  useFreshClone: z.boolean().optional(),
  resetDraftClone: z.boolean().optional(),
});

export const llmCancelPayloadSchema = z.object({
  reason: z.string().optional(),
  appendAfterCancel: llmAppendPayloadSchema.optional(),
});

export const llmClearPayloadSchema = z.object({
  preserveSystem: z.boolean().optional(),
});

export const llmDestroyPayloadSchema = z.object({
  reason: z.string().optional(),
});

export const llmStatusResultSchema = z.object({
  status: llmStatusSchema,
  driver: llmDriverSchema,
  provider: llmProviderSchema,
  policy: llmRoutingPolicySchema,
  suitability: llmSuitabilitySchema.optional(),
  resolvedDriver: llmDriverSchema.optional(),
  resolvedProvider: llmProviderSchema.optional(),
  timestamp: z.number(),
});

export const llmProgressResultSchema = z.object({
  percentage: z.number().min(0).max(100),
  loaded: z.number().optional(),
  total: z.number().optional(),
});

export const llmSessionCreatedResultSchema = z.object({
  created: z.boolean(),
  driver: llmDriverSchema,
  timestamp: z.number(),
});

export const llmResponseResultSchema = z.object({
  text: z.string(),
  status: z.literal('complete'),
  usage: llmTokenUsageSchema.optional(),
  inferenceSource: z.enum(['on_device', 'in_cloud']).optional(),
  driver: llmDriverSchema.optional(),
  model: z.string().optional(),
});

export const llmStreamedResultSchema = z.object({
  stream: z.custom<ReadableStream<unknown>>(),
  inferenceSource: z.enum(['on_device', 'in_cloud']).optional(),
  driver: llmDriverSchema.optional(),
});

export const llmItemResultSchema = z.object({
  key: z.string(),
  item: z.unknown(),
  index: z.number().int().nonnegative(),
  streamId: z.string().optional(),
  timestamp: z.number(),
});

export const llmFieldsResultSchema = z.record(z.string(), z.unknown());

export const llmQuotaResultSchema = z.object({
  inputUsage: z.number(),
  inputQuota: z.number(),
  ratio: z.number(),
  overflow: z.boolean(),
  timestamp: z.number(),
});

export const llmErrorResultSchema = z.object({
  operation: z.string(),
  message: z.string(),
  code: z.string().optional(),
});

export const llmPendingSessionCreatedSchema = llmSessionCreatedResultSchema;

export const llmPendingResponseSchema = llmResponseResultSchema.extend({
  timestamp: z.number(),
});

export const llmPendingStreamedSchema = llmStreamedResultSchema.extend({
  timestamp: z.number(),
});

export const llmPendingItemSchema = llmItemResultSchema;

export const llmPendingFieldsSchema = z.record(z.string(), z.unknown());

export const llmPendingErrorSchema = llmErrorDetailSchema.extend({
  timestamp: z.number(),
});

export const llmPendingPublishedStatusSchema = z.object({
  status: llmStatusSchema,
  driver: llmDriverSchema.optional(),
  provider: llmProviderSchema.optional(),
  timestamp: z.number(),
});

export const llmPendingAppendFlushSchema = z.object({
  content: z.string().min(1),
  role: z.enum(['system', 'user', 'assistant']),
  useFreshClone: z.boolean(),
  resetDraftClone: z.boolean(),
  seq: z.number().int().positive(),
  timestamp: z.number(),
});

export const llmPendingAvailabilityCheckSchema = z.object({
  seq: z.number().int().positive(),
  timestamp: z.number(),
});

export const llmPendingPromptApiInferSchema = z.object({
  seq: z.number().int().positive(),
  payload: llmInferPayloadSchema,
  timestamp: z.number(),
});

export const llmPendingPromptApiStreamSchema = z.object({
  executionId: z.number().int().positive(),
  prompt: z.string(),
  fallbackPrompt: z.string().optional(),
  useFreshClone: z.boolean(),
  adoptDraftClone: z.boolean(),
  timestamp: z.number(),
});

export const llmPendingSessionCreationSchema = z.object({
  seq: z.number().int().positive(),
  timestamp: z.number(),
});

export const llmPendingPromptApiCancelSchema = z.object({
  seq: z.number().int().positive(),
  timestamp: z.number(),
});

export const llmPendingFirebaseConfigureSchema = z.object({
  seq: z.number().int().positive(),
  timestamp: z.number(),
});

export const llmPendingFirebaseCancelSchema = z.object({
  seq: z.number().int().positive(),
  timestamp: z.number(),
});

export const llmPendingFirebaseInferSchema = z.object({
  requestId: z.string().min(1),
  payload: llmInferPayloadSchema,
  timestamp: z.number(),
});

export const llmPendingFirebaseStreamSchema = z.object({
  requestId: z.string().min(1),
  prompt: z.string().min(1),
  timestamp: z.number(),
});

export const toolDescriptorSchema = z.object({
  name: z.string().min(1),
  targetEvent: z.string().min(1),
  description: z.string().min(1),
  inputSchema: z.record(z.string(), z.unknown()).optional(),
});
