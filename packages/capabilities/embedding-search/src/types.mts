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
  storedEmbeddingRecordSchema,
} from './schema.mjs';

export { SignalType, DataType };

export type EmbeddingSearchFilters = z.infer<typeof embeddingSearchFiltersSchema>;
export type EmbeddingSearchQueryPayload = z.infer<typeof embeddingSearchQueryPayloadSchema>;
export type EmbeddingSearchGetStatsPayload = z.infer<typeof embeddingSearchGetStatsPayloadSchema>;
export type EmbeddingSearchHit = z.infer<typeof embeddingSearchHitSchema>;
export type EmbeddingSearchResults = z.infer<typeof embeddingSearchResultsSchema>;
export type EmbeddingSearchStats = z.infer<typeof embeddingSearchStatsSchema>;
export type EmbeddingSearchError = z.infer<typeof embeddingSearchErrorSchema>;
export type StoredEmbeddingRecord = z.infer<typeof storedEmbeddingRecordSchema>;
export type EmbeddingSearchBody = z.infer<typeof embeddingSearchBodySchema>;
