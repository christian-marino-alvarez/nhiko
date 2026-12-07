import { z } from 'zod';
import { DataType, SignalType } from './constants.mjs';
import {
  embeddingSearchBodySchema,
  embeddingSearchErrorSchema,
  embeddingSearchFiltersSchema,
  embeddingSearchGetStatsPayloadSchema,
  embeddingSearchHitSchema,
  embeddingSearchQueryPayloadSchema,
  embeddingSearchResultsSchema,
  embeddingSearchStatsSchema,
  memoryConsolidatedResultSchema,
  memoryDomainSchema,
  memoryFeedbackActionSchema,
  memoryFeedbackItemSchema,
  memoryFeedbackPayloadSchema,
  memoryRecallPayloadSchema,
  memoryRecalledResultSchema,
  memoryStoredResultSchema,
  memoryTierSchema,
  memoryUpsertPayloadSchema,
  scoredMemoryHitSchema,
  storedEmbeddingRecordSchema,
  storedMemoryRecordSchema,
} from './schema.mjs';

export { SignalType, DataType };

export type MemoryDomain = z.infer<typeof memoryDomainSchema>;
export type MemoryTier = z.infer<typeof memoryTierSchema>;
export type MemoryFeedbackAction = z.infer<typeof memoryFeedbackActionSchema>;
export type EmbeddingSearchFilters = z.infer<typeof embeddingSearchFiltersSchema>;
export type EmbeddingSearchQueryPayload = z.infer<typeof embeddingSearchQueryPayloadSchema>;
export type EmbeddingSearchGetStatsPayload = z.infer<typeof embeddingSearchGetStatsPayloadSchema>;
export type EmbeddingSearchHit = z.infer<typeof embeddingSearchHitSchema>;
export type EmbeddingSearchResults = z.infer<typeof embeddingSearchResultsSchema>;
export type EmbeddingSearchStats = z.infer<typeof embeddingSearchStatsSchema>;
export type EmbeddingSearchError = z.infer<typeof embeddingSearchErrorSchema>;
export type StoredEmbeddingRecord = z.infer<typeof storedEmbeddingRecordSchema>;
export type StoredMemoryRecord = z.infer<typeof storedMemoryRecordSchema>;
export type MemoryUpsertPayload = z.infer<typeof memoryUpsertPayloadSchema>;
export type MemoryFeedbackItem = z.infer<typeof memoryFeedbackItemSchema>;
export type MemoryFeedbackPayload = z.infer<typeof memoryFeedbackPayloadSchema>;
export type MemoryRecallPayload = z.infer<typeof memoryRecallPayloadSchema>;
export type ScoredMemoryHit = z.infer<typeof scoredMemoryHitSchema>;
export type MemoryStoredResult = z.infer<typeof memoryStoredResultSchema>;
export type MemoryConsolidatedResult = z.infer<typeof memoryConsolidatedResultSchema>;
export type MemoryRecalledResult = z.infer<typeof memoryRecalledResultSchema>;
export type EmbeddingSearchBody = z.infer<typeof embeddingSearchBodySchema>;
