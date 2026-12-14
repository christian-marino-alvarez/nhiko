import { z } from 'zod';
import {
  embeddingsEmbedPayloadSchema,
  embeddingsStrategySchema,
} from '@nhiko/capability-embeddings/schema';
import {
  memoryDomainSchema,
  memoryFeedbackItemSchema,
  memoryFeedbackPayloadSchema,
  memoryRecallPayloadSchema,
  memoryUpsertPayloadSchema,
  scoredMemoryHitSchema,
} from '@nhiko/capability-embedding-search/schema';
import {
  streamPipelineConfigurePayloadSchema,
  streamPipelineEnqueuePayloadSchema,
  streamPipelineFailPayloadSchema,
  streamPipelineTransformedPayloadSchema,
  streamPipelineWrittenPayloadSchema,
} from '@nhiko/capability-stream-pipeline/schema';
import { llmCreateSessionPayloadSchema, llmInferPayloadSchema } from '@nhiko/uca-llm/schema';
import { HIPPOCAMPUS_RECALL_MAX_TOKENS } from './constants.mjs';

export const hippocampusHydratePayloadSchema = z.object({
  sessionId: z.string().optional(),
  language: z.string().min(2).optional(),
  query: z.string().min(1).optional(),
});

export const hippocampusRememberPayloadSchema = z.object({
  requestId: z.string().optional(),
  id: z.string().min(1).optional(),
  content: z.string().min(1),
  topic: memoryDomainSchema,
  importance: z.number().min(0).max(1).optional().default(0.75),
  confidence: z.number().min(0).max(1).optional().default(0.8),
  tags: z.array(z.string()).optional().default([]),
  isNorm: z.boolean().optional().default(false),
  canonicalName: z.string().optional(),
  sessionId: z.string().optional(),
});

export const hippocampusConsolidatePayloadSchema = z.object({
  requestId: z.string().optional(),
  sessionId: z.string().optional(),
  items: z.array(memoryFeedbackItemSchema),
});

export const hippocampusRecallPayloadSchema = z.object({
  requestId: z.string().optional(),
  query: z.string().min(1),
  sessionId: z.string().optional(),
  maxTokens: z.number().int().positive().optional().default(HIPPOCAMPUS_RECALL_MAX_TOKENS),
  tier1Only: z.boolean().optional().default(false),
});

export const personalityProfileSchema = z.object({
  overridePersonality: z.string().nullable(),
  overrideTone: z.string().nullable(),
  overrideBehavior: z.string().nullable(),
  activeDirectives: z.array(z.string()),
  source: z.enum(['nano', 'deterministic']),
  updatedAt: z.number(),
});

export const hippocampusPersonalityUpdatedSchema = z.object({
  profile: personalityProfileSchema,
  directivesCount: z.number().int().nonnegative(),
  source: z.enum(['nano', 'deterministic']),
  timestamp: z.number(),
});

export const hippocampusRecalledResultSchema = z.object({
  requestId: z.string().optional(),
  purpose: z.enum(['hydrate', 'turn', 'personality']).optional(),
  query: z.string(),
  tier1: z.array(scoredMemoryHitSchema),
  tier2: z.array(scoredMemoryHitSchema),
  tier3: z.array(scoredMemoryHitSchema),
  tier2Formatted: z.string(),
  tier3Formatted: z.string(),
  queryVector: z.array(z.number()).nullable().optional(),
  strategy: embeddingsStrategySchema.optional(),
  estimatedTokens: z.number().int().nonnegative(),
  timestamp: z.number(),
});

export const hippocampusReadyResultSchema = z.object({
  embeddingsReady: z.boolean(),
  llmAvailable: z.boolean(),
  embeddingsBackend: z.string(),
  timestamp: z.number(),
});

export const hippocampusConsolidatedResultSchema = z.object({
  requestId: z.string().optional(),
  appliedCount: z.number().int().nonnegative(),
  createdIds: z.array(z.string()),
  updatedIds: z.array(z.string()),
  forgottenIds: z.array(z.string()),
  totalMemories: z.number().int().nonnegative(),
  timestamp: z.number(),
});

export const hippocampusErrorSchema = z.object({
  requestId: z.string().optional(),
  operation: z.string(),
  message: z.string(),
  timestamp: z.number(),
});

export const hippocampusPipelineOpKindSchema = z.enum(['remember', 'consolidate', 'recall']);
export const hippocampusRecallPurposeSchema = z.enum(['hydrate', 'turn', 'personality']);

export const hippocampusQueuedOpSchema = z.object({
  kind: hippocampusPipelineOpKindSchema,
  requestId: z.string(),
  purpose: hippocampusRecallPurposeSchema.optional(),
  remember: hippocampusRememberPayloadSchema.optional(),
  consolidate: hippocampusConsolidatePayloadSchema.optional(),
  recall: hippocampusRecallPayloadSchema.optional(),
  skipEmbed: z.boolean().optional(),
});

export const hippocampusActivePipelineOpSchema = z.object({
  pipelineId: z.string(),
  kind: hippocampusPipelineOpKindSchema,
  requestId: z.string(),
  purpose: hippocampusRecallPurposeSchema.optional(),
  remember: hippocampusRememberPayloadSchema.optional(),
  consolidate: hippocampusConsolidatePayloadSchema.optional(),
  recall: hippocampusRecallPayloadSchema.optional(),
  remainingIndices: z.array(z.number().int().nonnegative()).optional(),
  activeEmbedRequestId: z.string().optional(),
  tier1Impacted: z.boolean().optional(),
  skipEmbed: z.boolean().optional(),
  rememberVector: z.array(z.number()).nullable().optional(),
  rememberStrategy: embeddingsStrategySchema.optional(),
  queryVector: z.array(z.number()).nullable().optional(),
  strategy: embeddingsStrategySchema.optional(),
});

export const hippocampusSynthesizerOutputSchema = z.object({
  overridePersonality: z.string().nullable(),
  overrideTone: z.string().nullable(),
  overrideBehavior: z.string().nullable(),
  activeDirectives: z.array(z.string()),
});

export const hippocampusBodySchema = z.object({
  sessionId: z.string(),
  language: z.string(),
  embeddingsReady: z.boolean(),
  embeddingsBackend: z.string(),
  llmAvailable: z.boolean(),
  isSynthesizing: z.boolean(),
  lastTier1Fingerprint: z.string(),
  activePipelineOp: hippocampusActivePipelineOpSchema.nullable(),
  pendingPreparePayload: z.object({ timestamp: z.number() }).nullable(),
  pendingPipelineConfigurePayload: streamPipelineConfigurePayloadSchema.nullable(),
  pendingPipelineEnqueuePayload: streamPipelineEnqueuePayloadSchema.nullable(),
  pendingPipelineTransformedPayload: streamPipelineTransformedPayloadSchema.nullable(),
  pendingPipelineWrittenPayload: streamPipelineWrittenPayloadSchema.nullable(),
  pendingPipelineFailPayload: streamPipelineFailPayloadSchema.nullable(),
  pendingUpsertPayload: memoryUpsertPayloadSchema.nullable(),
  pendingFeedbackPayload: memoryFeedbackPayloadSchema.nullable(),
  pendingRecallDispatchPayload: memoryRecallPayloadSchema.nullable(),
  pendingEmbedPayload: embeddingsEmbedPayloadSchema.nullable(),
  pendingLlmCreateSessionPayload: llmCreateSessionPayloadSchema.nullable(),
  pendingSynthInferPayload: llmInferPayloadSchema.nullable(),
  lastTier1Hits: z.array(scoredMemoryHitSchema),
  lastReady: hippocampusReadyResultSchema.nullable(),
  lastRecalled: hippocampusRecalledResultSchema.nullable(),
  lastPersonalityUpdate: hippocampusPersonalityUpdatedSchema.nullable(),
  lastConsolidated: hippocampusConsolidatedResultSchema.nullable(),
  lastError: hippocampusErrorSchema.nullable(),
});
