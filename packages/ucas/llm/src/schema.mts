import { z } from 'zod';
import {
  LlmStatus,
  LlmProvider,
  LlmDriver,
  LlmRoutingPolicy,
  LlmIntent,
  LlmSuitabilityScore,
  LlmPromptApiAvailability,
  LlmRecommendation,
} from './constants.mjs';

export const llmStatusSchema = z.nativeEnum(LlmStatus);
export const llmProviderSchema = z.nativeEnum(LlmProvider);
export const llmDriverSchema = z.nativeEnum(LlmDriver);
export const llmRoutingPolicySchema = z.nativeEnum(LlmRoutingPolicy);
export const llmIntentSchema = z.nativeEnum(LlmIntent);
export const llmSuitabilityScoreSchema = z.nativeEnum(LlmSuitabilityScore);
export const llmPromptApiAvailabilitySchema = z.nativeEnum(LlmPromptApiAvailability);
export const llmRecommendationSchema = z.nativeEnum(LlmRecommendation);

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

export const llmToolCallSchema = z.object({
  callId: z.string(),
  name: z.string().optional(),
  args: z.record(z.string(), z.unknown()).optional(),
  tool: z.string(),
  arguments: z.record(z.string(), z.unknown()),
  supported: z.boolean().default(true),
  rawCallText: z.string().optional(),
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

// Payloads de Entrada
export const llmConfigurePayloadSchema = z.object({
  provider: llmProviderSchema.optional(),
  driver: llmDriverSchema.optional(),
  policy: llmRoutingPolicySchema.optional(),
  model: z.string().optional(),
  apiKey: z.string().optional(),
  endpoint: z.string().url().optional(),
  systemInstruction: z.string().optional(),
  initialPrompts: z.array(llmInitialMessageSchema).optional(),
  language: z.string().optional(),
  temperature: z.number().min(0).max(2).optional(),
  topK: z.number().positive().optional(),
});

export const llmAvailablePayloadSchema = z.object({
  driver: llmDriverSchema.optional(),
  checkHardware: z.boolean().optional(),
});

export const llmDownloadPayloadSchema = z.object({
  model: z.string().optional(),
});

export const llmCreateSessionPayloadSchema = z.object({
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
  language: z.string().optional(),
  tools: z.array(llmToolDefinitionSchema).optional(),
  temperature: z.number().min(0).max(2).optional(),
  topK: z.number().positive().optional(),
  maxTokens: z.number().positive().optional(),
  responseConstraint: z.record(z.string(), z.unknown()).optional(),
  omitResponseConstraintInput: z.boolean().optional(),
  useFreshClone: z.boolean().optional(),
  imageDataUrl: z.string().optional(),
});

export const llmStreamPayloadSchema = z
  .object({
    prompt: z.string().optional(),
    stream: z
      .custom<ReadableStream>(
        (val) => typeof val === 'object' && val !== null && 'getReader' in val,
        { message: 'Debe ser una instancia de ReadableStream' }
      )
      .optional(),
    intent: llmIntentSchema.optional(),
    systemInstruction: z.string().optional(),
    initialPrompts: z.array(llmInitialMessageSchema).optional(),
    language: z.string().optional(),
    tools: z.array(llmToolDefinitionSchema).optional(),
    temperature: z.number().min(0).max(2).optional(),
    topK: z.number().positive().optional(),
    maxTokens: z.number().positive().optional(),
    responseConstraint: z.record(z.string(), z.unknown()).optional(),
    omitResponseConstraintInput: z.boolean().optional(),
    expectIntent: z.boolean().optional(),
  })
  .refine((data) => Boolean(data.prompt?.trim() || data.stream), {
    message: 'Debe proporcionar prompt o stream',
  });

export const llmAppendPayloadSchema = z.object({
  role: z.enum(['user', 'assistant', 'system']),
  content: z.string(),
});

export const llmToolResultPayloadSchema = z.object({
  callId: z.string(),
  result: z.unknown(),
  error: z.string().optional(),
});

export const llmCancelPayloadSchema = z.object({
  reason: z.string().optional(),
});

export const llmClearPayloadSchema = z.object({
  preserveSystem: z.boolean().optional(),
});

export const llmDestroyPayloadSchema = z.object({
  reason: z.string().optional(),
});

// Resultados de Salida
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

export const llmStreamResultSchema = z.object({
  chunk: z.string(),
  accumulated: z.string(),
  done: z.boolean(),
});

export const llmStreamedResultSchema = z.object({
  stream: z.custom<ReadableStream<string>>(),
  speechStream: z.custom<ReadableStream<string>>().optional(),
  chatStream: z.custom<ReadableStream<string>>().optional(),
  inferenceSource: z.enum(['on_device', 'in_cloud']).optional(),
  driver: llmDriverSchema.optional(),
});

export const llmIntentResultSchema = z.object({
  purpose: z.string(),
  context: z.string(),
  workflowState: z.enum(['analize', 'speak', 'navigate', 'interaction']).optional(),
  state: z
    .object({
      name: z.enum(['analize', 'speak', 'navigate', 'interaction']),
      status: z.enum(['pending', 'ready', 'done', 'blocked']),
      transition: z.enum(['analize', 'speak', 'navigate', 'interaction']).nullable(),
    })
    .optional(),
  requirements: z.record(z.string(), z.unknown()).optional(),
});

export const llmToolCallResultSchema = z.object({
  callId: z.string(),
  name: z.string().optional(),
  args: z.record(z.string(), z.unknown()).optional(),
  tool: z.string(),
  arguments: z.record(z.string(), z.unknown()),
  supported: z.boolean().default(true),
  rawCallText: z.string().optional(),
});

export const llmTokensResultSchema = z.object({
  usage: llmTokenUsageSchema,
});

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

