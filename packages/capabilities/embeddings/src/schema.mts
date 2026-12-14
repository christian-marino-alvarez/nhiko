import { z } from 'zod';
import {
  EMBEDDINGS_BACKENDS,
  EMBEDDINGS_DEFAULT_TOP_K,
  EMBEDDINGS_EMBED_ROLES,
} from './constants.mjs';

export const embeddingsBackendSchema = z.enum(EMBEDDINGS_BACKENDS);
export const embeddingsEmbedRoleSchema = z.enum(EMBEDDINGS_EMBED_ROLES);

export const embeddingsStrategySchema = z.object({
  backend: embeddingsBackendSchema,
  modelId: z.string(),
  dim: z.number().int().nonnegative(),
});

export const embeddingsPreparePayloadSchema = z.object({});

export const embeddingsEmbedPayloadSchema = z.object({
  requestId: z.string().optional(),
  text: z.string().min(1),
  title: z.string().optional(),
  role: embeddingsEmbedRoleSchema.optional().default('query'),
});

export const embeddingsIndexPayloadSchema = z.object({
  requestId: z.string().optional(),
  url: z.string().min(1),
  title: z.string(),
  facts: z.string().min(1),
  tabId: z.number().int().positive().nullable().optional(),
  timestamp: z.number().optional(),
});

export const embeddingsSearchPayloadSchema = z.object({
  requestId: z.string().optional(),
  query: z.string().min(1),
  topK: z.number().int().min(1).max(20).optional().default(EMBEDDINGS_DEFAULT_TOP_K),
});

export const embeddingsClearPayloadSchema = z.object({});

export const embeddingsReadyResultSchema = z.object({
  backend: embeddingsBackendSchema,
  modelId: z.string(),
  dim: z.number().int().nonnegative(),
  fallbackReason: z.string().optional(),
  timestamp: z.number(),
});

export const embeddingsEmbeddedResultSchema = z.object({
  requestId: z.string().optional(),
  text: z.string(),
  role: embeddingsEmbedRoleSchema,
  vector: z.array(z.number()).nullable(),
  strategy: embeddingsStrategySchema,
  timestamp: z.number(),
});

export const embeddingsIndexedResultSchema = z.object({
  requestId: z.string().optional(),
  url: z.string(),
  title: z.string(),
  backend: embeddingsBackendSchema,
  modelId: z.string(),
  totalIndexed: z.number().int().nonnegative(),
  timestamp: z.number(),
});

export const embeddingsSearchHitSchema = z.object({
  url: z.string(),
  title: z.string(),
  facts: z.string(),
  score: z.number(),
  updatedAt: z.number(),
});

export const embeddingsResultsSchema = z.object({
  requestId: z.string().optional(),
  query: z.string(),
  backend: embeddingsBackendSchema,
  modelId: z.string(),
  hits: z.array(embeddingsSearchHitSchema),
  timestamp: z.number(),
});

export const embeddingsClearedResultSchema = z.object({
  cleared: z.boolean(),
  timestamp: z.number(),
});

export const embeddingsErrorSchema = z.object({
  requestId: z.string().optional(),
  operation: z.string(),
  message: z.string(),
  timestamp: z.number(),
});

export const embeddingsBodySchema = z.object({
  ready: z.boolean(),
  backend: embeddingsBackendSchema,
  modelId: z.string(),
  lastReady: embeddingsReadyResultSchema.nullable(),
  lastEmbedded: embeddingsEmbeddedResultSchema.nullable(),
  lastIndexed: embeddingsIndexedResultSchema.nullable(),
  lastResults: embeddingsResultsSchema.nullable(),
  lastCleared: embeddingsClearedResultSchema.nullable(),
  lastError: embeddingsErrorSchema.nullable(),
});
