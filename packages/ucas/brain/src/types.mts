import type { z } from 'zod';
import type {
  brainActionSchema,
  brainAnalysisResponseSchema,
  brainAssistedFilterContinuationSchema,
  brainBodySchema,
  brainCancelPayloadSchema,
  brainCompletedResultSchema,
  brainDialogEntrySchema,
  brainDomainToolsCatalogSchema,
  brainFailedResultSchema,
  brainGetSessionPayloadSchema,
  brainPageContextSchema,
  brainPublishedToolSchema,
  brainSetSyncPayloadSchema,
  brainStepResultSummarySchema,
  brainSyncUpdatedResultSchema,
  brainToolCallDispatchSchema,
  brainToolResultEnvelopeSchema,
  brainTurnPayloadSchema,
  brainVisualElementSchema,
} from './schema.mjs';

export type BrainDialogEntry = z.infer<typeof brainDialogEntrySchema>;
export type BrainTurnPayload = z.infer<typeof brainTurnPayloadSchema>;
export type BrainCancelPayload = z.infer<typeof brainCancelPayloadSchema>;
export type BrainSetSyncPayload = z.infer<typeof brainSetSyncPayloadSchema>;
export type BrainSyncUpdatedResult = z.infer<typeof brainSyncUpdatedResultSchema>;
export type BrainGetSessionPayload = z.infer<typeof brainGetSessionPayloadSchema>;
export type BrainAction = z.infer<typeof brainActionSchema>;
export type BrainPublishedTool = z.infer<typeof brainPublishedToolSchema>;
export type BrainDomainToolsCatalog = z.infer<typeof brainDomainToolsCatalogSchema>;
export type BrainToolCallDispatch = z.infer<typeof brainToolCallDispatchSchema>;
export type BrainToolResultEnvelope = z.infer<typeof brainToolResultEnvelopeSchema>;
export type BrainCompletedResult = z.infer<typeof brainCompletedResultSchema>;
export type BrainFailedResult = z.infer<typeof brainFailedResultSchema>;
export type BrainAnalysisResponse = z.infer<typeof brainAnalysisResponseSchema>;
export type BrainAssistedFilterContinuation = z.infer<typeof brainAssistedFilterContinuationSchema>;
export type BrainStepResultSummary = z.infer<typeof brainStepResultSummarySchema>;
export type BrainPageContext = z.infer<typeof brainPageContextSchema>;
export type BrainVisualElement = z.infer<typeof brainVisualElementSchema>;
export type BrainBody = z.infer<typeof brainBodySchema>;
