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

export const pendingEmbedRequestSchema = z.object({
  requestId: z.string(),
  kind: z.enum(['upsert', 'recall', 'consolidate']),
  remember: hippocampusRememberPayloadSchema.optional(),
  recall: hippocampusRecallPayloadSchema.optional(),
  itemIndex: z.number().int().nonnegative().optional(),
});

export const pendingConsolidationBatchSchema = z.object({
  requestId: z.string().optional(),
  sessionId: z.string().optional(),
  items: z.array(memoryFeedbackItemSchema),
  remainingIndices: z.array(z.number().int().nonnegative()),
});

export const pendingRecallMetadataSchema = z.object({
  requestId: z.string(),
  purpose: z.enum(['hydrate', 'turn', 'personality']),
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
  pendingTier1Refresh: z.boolean(),
  lastTier1Fingerprint: z.string(),
  pendingPreparePayload: z.object({ timestamp: z.number() }).nullable(),
  pendingEmbedRequests: z.array(pendingEmbedRequestSchema),
  pendingRecallRequests: z.array(pendingRecallMetadataSchema),
  pendingUpsertPayload: memoryUpsertPayloadSchema.nullable(),
  pendingFeedbackPayload: memoryFeedbackPayloadSchema.nullable(),
  pendingRecallDispatchPayload: memoryRecallPayloadSchema.nullable(),
  pendingEmbedPayload: embeddingsEmbedPayloadSchema.nullable(),
  pendingLlmCreateSessionPayload: llmCreateSessionPayloadSchema.nullable(),
  pendingSynthInferPayload: llmInferPayloadSchema.nullable(),
  pendingConsolidationQueue: z.array(pendingConsolidationBatchSchema),
  lastTier1Hits: z.array(scoredMemoryHitSchema),
  personalityProfile: personalityProfileSchema,
  lastReady: hippocampusReadyResultSchema.nullable(),
  lastRecalled: hippocampusRecalledResultSchema.nullable(),
  lastPersonalityUpdate: hippocampusPersonalityUpdatedSchema.nullable(),
  lastConsolidated: hippocampusConsolidatedResultSchema.nullable(),
  lastError: hippocampusErrorSchema.nullable(),
  strategy: embeddingsStrategySchema.optional(),
});
