import { z } from 'zod';
import { DataType, SignalType } from './constants.mjs';
import {
  embeddingsBackendSchema,
  embeddingsBodySchema,
  embeddingsClearedResultSchema,
  embeddingsClearPayloadSchema,
  embeddingsEmbeddedResultSchema,
  embeddingsEmbedPayloadSchema,
  embeddingsEmbedRoleSchema,
  embeddingsErrorSchema,
  embeddingsIndexedResultSchema,
  embeddingsIndexPayloadSchema,
  embeddingsPreparePayloadSchema,
  embeddingsReadyResultSchema,
  embeddingsResultsSchema,
  embeddingsSearchHitSchema,
  embeddingsSearchPayloadSchema,
  embeddingsStrategySchema,
} from './schema.mjs';

export { SignalType, DataType };

export type EmbeddingsBackend = z.infer<typeof embeddingsBackendSchema>;
export type EmbeddingsEmbedRole = z.infer<typeof embeddingsEmbedRoleSchema>;
export type EmbeddingsStrategy = z.infer<typeof embeddingsStrategySchema>;
export type EmbeddingsPreparePayload = z.infer<typeof embeddingsPreparePayloadSchema>;
export type EmbeddingsEmbedPayload = z.infer<typeof embeddingsEmbedPayloadSchema>;
export type EmbeddingsEmbeddedResult = z.infer<typeof embeddingsEmbeddedResultSchema>;
export type EmbeddingsIndexPayload = z.infer<typeof embeddingsIndexPayloadSchema>;
export type EmbeddingsSearchPayload = z.infer<typeof embeddingsSearchPayloadSchema>;
export type EmbeddingsClearPayload = z.infer<typeof embeddingsClearPayloadSchema>;
export type EmbeddingsReadyResult = z.infer<typeof embeddingsReadyResultSchema>;
export type EmbeddingsIndexedResult = z.infer<typeof embeddingsIndexedResultSchema>;
export type EmbeddingsSearchHit = z.infer<typeof embeddingsSearchHitSchema>;
export type EmbeddingsResults = z.infer<typeof embeddingsResultsSchema>;
export type EmbeddingsClearedResult = z.infer<typeof embeddingsClearedResultSchema>;
export type EmbeddingsError = z.infer<typeof embeddingsErrorSchema>;
export type EmbeddingsBody = z.infer<typeof embeddingsBodySchema>;
