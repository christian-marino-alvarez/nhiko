import { z } from 'zod';
import { streamStateUpdateSchema } from '@nhiko/capability-stream-transformer/schema';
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
  imageDataUrl: z.string().optional(),
});

export const llmStreamPayloadSchema = z
  .object({
    prompt: z.string().optional(),
    fallbackPrompt: z.string().optional(),
    stream: z
      .custom<ReadableStream<unknown>>(
        (val) => typeof val === 'object' && val !== null && 'getReader' in val,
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
    expectIntent: z.boolean().optional(),
  })
  .refine((data) => Boolean(data.prompt?.trim() || data.stream), {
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
  speech: z.string().optional(),
  navigation: z.boolean().optional(),
  reasoning: z.boolean().optional(),
  navigationAim: z.union([z.null(), z.string()]).optional(),
  dispatcherAim: z.union([z.null(), z.string()]).optional(),
  stateUpdate: streamStateUpdateSchema,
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

export const toolDescriptorSchema = z.object({
  name: z.string().min(1),
  targetEvent: z.string().min(1),
  description: z.string().min(1),
  inputSchema: z.record(z.string(), z.unknown()).optional(),
});

function resolveEnumTypeName(
  enumValues: readonly string[],
  enumRegistry?: Record<string, readonly string[]>,
): string | null {
  let matchedName: string | null = null;
  if (enumRegistry && enumValues.length > 0) {
    for (const [enumName, registeredValues] of Object.entries(enumRegistry)) {
      if (
        registeredValues.length === enumValues.length &&
        registeredValues.every((value, index) => value === enumValues[index])
      ) {
        matchedName = enumName;
        break;
      }
    }
  }
  return matchedName;
}

export function formatEnumsForPrompt(
  enums: Record<string, readonly string[]>,
  title: string = 'ENUMS',
): string {
  const normalized: Record<string, string[]> = {};
  for (const [key, values] of Object.entries(enums)) {
    normalized[key] = [...values];
  }
  return `${title}:\n${JSON.stringify(normalized, null, 2)}`;
}

export function formatDescribedEnumsForPrompt(
  enums: Record<string, Record<string, string>>,
  title: string = 'ENUMS',
  description?: string,
): string {
  const header = description ? `${title} (${description}):` : `${title}:`;
  return `${header}\n${JSON.stringify(enums, null, 2)}`;
}

export function formatJsonSchemaTemplateForPrompt(
  node: Record<string, unknown>,
  enumRegistry?: Record<string, readonly string[]>,
): unknown {
  const description = typeof node.description === 'string' ? node.description.trim() : '';
  const enumValues = Array.isArray(node.enum)
    ? node.enum.filter((v): v is string => typeof v === 'string')
    : [];
  let result: unknown = description || String(node.type ?? 'any');

  if (node.properties && typeof node.properties === 'object') {
    const obj: Record<string, unknown> = {};
    for (const [key, child] of Object.entries(node.properties as Record<string, unknown>)) {
      if (child && typeof child === 'object') {
        obj[key] = formatJsonSchemaTemplateForPrompt(
          child as Record<string, unknown>,
          enumRegistry,
        );
      }
    }
    result = obj;
  } else if (node.items && typeof node.items === 'object' && !Array.isArray(node.items)) {
    const itemsNode = node.items as Record<string, unknown>;
    if (itemsNode.properties && typeof itemsNode.properties === 'object') {
      result = [formatJsonSchemaTemplateForPrompt(itemsNode, enumRegistry)];
    } else {
      const itemEnum = Array.isArray(itemsNode.enum)
        ? itemsNode.enum.filter((v): v is string => typeof v === 'string')
        : [];
      const itemEnumRef = resolveEnumTypeName(itemEnum, enumRegistry);
      const itemHint = itemEnumRef
        ? itemEnumRef
        : itemEnum.length > 0
          ? itemEnum.join('|')
          : String(itemsNode.type ?? 'string');
      result = description ? `[${itemHint}] - ${description}` : `[${itemHint}]`;
    }
  } else if (enumValues.length > 0) {
    const enumRef = resolveEnumTypeName(enumValues, enumRegistry);
    const enumHint = enumRef ?? enumValues.join('|');
    result = description ? `${enumHint} - ${description}` : enumHint;
  }

  return result;
}

export function formatZodSchemaDescriptionsForPrompt(
  schema: z.ZodType,
  title: string,
  enumRegistry?: Record<string, readonly string[]>,
): string {
  const rawJsonSchema = z.toJSONSchema(schema) as Record<string, unknown>;
  const rootDescription =
    typeof rawJsonSchema.description === 'string' ? rawJsonSchema.description.trim() : '';
  const template = formatJsonSchemaTemplateForPrompt(rawJsonSchema, enumRegistry);
  const header = rootDescription ? `${title} (${rootDescription}):` : `${title}:`;
  return `${header}\n${JSON.stringify(template, null, 2)}`;
}
