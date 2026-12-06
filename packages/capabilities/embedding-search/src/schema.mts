import { z } from 'zod';
import { embeddingsStrategySchema } from '@nhiko/capability-embeddings/schema';
import {
  EMBEDDING_SEARCH_DEFAULT_MIN_SCORE,
  EMBEDDING_SEARCH_DEFAULT_TOP_K,
} from './constants.mjs';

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

export const embeddingSearchBodySchema = z.object({
  ready: z.boolean(),
  lastResults: embeddingSearchResultsSchema.nullable(),
  lastStats: embeddingSearchStatsSchema.nullable(),
  lastError: embeddingSearchErrorSchema.nullable(),
});
