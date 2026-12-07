import { z } from 'zod';
import { embeddingsStrategySchema } from '@nhiko/capability-embeddings/schema';
import {
  EMBEDDING_SEARCH_DEFAULT_MIN_SCORE,
  EMBEDDING_SEARCH_DEFAULT_TOP_K,
  MEMORY_DOMAINS,
  MEMORY_FEEDBACK_ACTIONS,
  MEMORY_MAX_TOKENS_DEFAULT,
  MEMORY_TIERS,
} from './constants.mjs';

export const memoryDomainSchema = z.enum(MEMORY_DOMAINS);
export const memoryTierSchema = z.enum(MEMORY_TIERS);
export const memoryFeedbackActionSchema = z.enum(MEMORY_FEEDBACK_ACTIONS);

export const embeddingSearchFiltersSchema = z.object({
  host: z.string().min(1).optional(),
  urlContains: z.string().min(1).optional(),
  sinceTimestamp: z.number().nonnegative().optional(),
});

export const embeddingSearchQueryPayloadSchema = z.object({
  requestId: z.string().optional(),
  query: z.string().min(1),
  queryVector: z.array(z.number()).nullable().optional(),
  strategy: embeddingsStrategySchema.optional(),
  topK: z.number().int().min(1).max(20).optional().default(EMBEDDING_SEARCH_DEFAULT_TOP_K),
  minScore: z.number().min(0).max(1).optional().default(EMBEDDING_SEARCH_DEFAULT_MIN_SCORE),
  filters: embeddingSearchFiltersSchema.optional(),
});

export const embeddingSearchGetStatsPayloadSchema = z.object({
  requestId: z.string().optional(),
});

export const embeddingSearchHitSchema = z.object({
  url: z.string(),
  title: z.string(),
  facts: z.string(),
  score: z.number(),
  semanticScore: z.number(),
  lexicalScore: z.number(),
  modelId: z.string(),
  updatedAt: z.number(),
});

export const embeddingSearchResultsSchema = z.object({
  requestId: z.string().optional(),
  query: z.string(),
  strategy: embeddingsStrategySchema,
  totalScanned: z.number().int().nonnegative(),
  strategyMatched: z.number().int().nonnegative(),
  hits: z.array(embeddingSearchHitSchema),
  timestamp: z.number(),
});

export const embeddingSearchStatsSchema = z.object({
  requestId: z.string().optional(),
  totalPages: z.number().int().nonnegative(),
  strategies: z.record(z.string(), z.number().int().nonnegative()),
  timestamp: z.number(),
});

export const embeddingSearchErrorSchema = z.object({
  requestId: z.string().optional(),
  operation: z.string(),
  message: z.string(),
  timestamp: z.number(),
});

export const storedEmbeddingRecordSchema = z.object({
  url: z.string(),
  title: z.string(),
  facts: z.string(),
  modelId: z.string(),
  strategy: embeddingsStrategySchema.optional(),
  vector: z.array(z.number()).nullable(),
  updatedAt: z.number(),
});

export const storedMemoryRecordSchema = z.object({
  id: z.string().min(1),
  content: z.string().min(1),
  topic: memoryDomainSchema,
  importance: z.number().min(0).max(1),
  confidence: z.number().min(0).max(1),
  modelId: z.string(),
  strategy: embeddingsStrategySchema.optional(),
  vector: z.array(z.number()).nullable(),
  tags: z.array(z.string()),
  isNorm: z.boolean(),
  canonicalName: z.string().optional(),
  supersedesId: z.string().optional(),
  sessionId: z.string().optional(),
  createdAt: z.number(),
  updatedAt: z.number(),
  accessCount: z.number().int().nonnegative(),
  decay: z.number().min(0).max(1),
});

export const memoryUpsertPayloadSchema = z.object({
  requestId: z.string().optional(),
  id: z.string().min(1).optional(),
  content: z.string().min(1),
  topic: memoryDomainSchema,
  importance: z.number().min(0).max(1).optional().default(0.7),
  confidence: z.number().min(0).max(1).optional().default(0.75),
  vector: z.array(z.number()).nullable().optional(),
  strategy: embeddingsStrategySchema.optional(),
  tags: z.array(z.string()).optional().default([]),
  isNorm: z.boolean().optional().default(false),
  canonicalName: z.string().optional(),
  sessionId: z.string().optional(),
});

export const memoryFeedbackItemSchema = z.object({
  action: memoryFeedbackActionSchema,
  targetId: z.string().optional(),
  mergeWithId: z.string().optional(),
  content: z.string().optional(),
  topic: memoryDomainSchema.optional(),
  importance: z.number().min(0).max(1).optional(),
  confidence: z.number().min(0).max(1).optional(),
  vector: z.array(z.number()).nullable().optional(),
  strategy: embeddingsStrategySchema.optional(),
  tags: z.array(z.string()).optional(),
  isNorm: z.boolean().optional(),
  canonicalName: z.string().optional(),
  reason: z.string().optional(),
});

export const memoryFeedbackPayloadSchema = z.object({
  requestId: z.string().optional(),
  sessionId: z.string().optional(),
  items: z.array(memoryFeedbackItemSchema),
});

export const memoryRecallPayloadSchema = z.object({
  requestId: z.string().optional(),
  query: z.string().min(1),
  queryVector: z.array(z.number()).nullable().optional(),
  strategy: embeddingsStrategySchema.optional(),
  sessionId: z.string().optional(),
  maxTokens: z.number().int().positive().optional().default(MEMORY_MAX_TOKENS_DEFAULT),
  tier1Only: z.boolean().optional().default(false),
  topKOverrides: z
    .object({
      tier1: z.number().int().min(0).max(12).optional(),
      tier2: z.number().int().min(0).max(12).optional(),
      tier3: z.number().int().min(0).max(12).optional(),
    })
    .optional(),
});

export const scoredMemoryHitSchema = z.object({
  id: z.string(),
  content: z.string(),
  topic: memoryDomainSchema,
  tier: memoryTierSchema,
  importance: z.number(),
  confidence: z.number(),
  isNorm: z.boolean(),
  canonicalName: z.string().optional(),
  tags: z.array(z.string()),
  score: z.number(),
  rawSimilarity: z.number(),
  updatedAt: z.number(),
});

export const memoryStoredResultSchema = z.object({
  requestId: z.string().optional(),
  record: storedMemoryRecordSchema,
  deduplicated: z.boolean(),
  totalMemories: z.number().int().nonnegative(),
  timestamp: z.number(),
});

export const memoryConsolidatedResultSchema = z.object({
  requestId: z.string().optional(),
  appliedCount: z.number().int().nonnegative(),
  createdIds: z.array(z.string()),
  updatedIds: z.array(z.string()),
  forgottenIds: z.array(z.string()),
  totalMemories: z.number().int().nonnegative(),
  timestamp: z.number(),
});

export const memoryRecalledResultSchema = z.object({
  requestId: z.string().optional(),
  query: z.string(),
  tier1: z.array(scoredMemoryHitSchema),
  tier2: z.array(scoredMemoryHitSchema),
  tier3: z.array(scoredMemoryHitSchema),
  totalScanned: z.number().int().nonnegative(),
  estimatedTokens: z.number().int().nonnegative(),
  timestamp: z.number(),
});

export const embeddingSearchBodySchema = z.object({
  ready: z.boolean(),
  lastResults: embeddingSearchResultsSchema.nullable(),
  lastStats: embeddingSearchStatsSchema.nullable(),
  lastMemoryStored: memoryStoredResultSchema.nullable(),
  lastMemoryConsolidated: memoryConsolidatedResultSchema.nullable(),
  lastMemoryRecalled: memoryRecalledResultSchema.nullable(),
  lastError: embeddingSearchErrorSchema.nullable(),
});
