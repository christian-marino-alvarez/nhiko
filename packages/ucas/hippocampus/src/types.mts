import { z } from 'zod';
import { DataType, SignalType } from './constants.mjs';
import {
  hippocampusBodySchema,
  hippocampusConsolidatePayloadSchema,
  hippocampusConsolidatedResultSchema,
  hippocampusErrorSchema,
  hippocampusHydratePayloadSchema,
  hippocampusPersonalityUpdatedSchema,
  hippocampusReadyResultSchema,
  hippocampusRecallPayloadSchema,
  hippocampusRecalledResultSchema,
  hippocampusRememberPayloadSchema,
  hippocampusSynthesizerOutputSchema,
  pendingConsolidationBatchSchema,
  pendingEmbedRequestSchema,
  pendingRecallMetadataSchema,
  personalityProfileSchema,
} from './schema.mjs';

export { SignalType, DataType };

export type HippocampusHydratePayload = z.infer<typeof hippocampusHydratePayloadSchema>;
export type HippocampusRememberPayload = z.infer<typeof hippocampusRememberPayloadSchema>;
export type HippocampusConsolidatePayload = z.infer<typeof hippocampusConsolidatePayloadSchema>;
export type HippocampusRecallPayload = z.infer<typeof hippocampusRecallPayloadSchema>;
export type PersonalityProfile = z.infer<typeof personalityProfileSchema>;
export type HippocampusPersonalityUpdated = z.infer<typeof hippocampusPersonalityUpdatedSchema>;
export type HippocampusRecalledResult = z.infer<typeof hippocampusRecalledResultSchema>;
export type HippocampusReadyResult = z.infer<typeof hippocampusReadyResultSchema>;
export type HippocampusConsolidatedResult = z.infer<typeof hippocampusConsolidatedResultSchema>;
export type HippocampusError = z.infer<typeof hippocampusErrorSchema>;
export type PendingEmbedRequest = z.infer<typeof pendingEmbedRequestSchema>;
export type PendingConsolidationBatch = z.infer<typeof pendingConsolidationBatchSchema>;
export type PendingRecallMetadata = z.infer<typeof pendingRecallMetadataSchema>;
export type HippocampusSynthesizerOutput = z.infer<typeof hippocampusSynthesizerOutputSchema>;
export type HippocampusBody = z.infer<typeof hippocampusBodySchema>;
