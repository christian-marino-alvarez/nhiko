import type { z } from 'zod';
import type {
  brainActionSchema,
  brainAnalysisResponseSchema,
  brainAssistedFilterContinuationSchema,
  brainBodySchema,
  brainCancelPayloadSchema,
  brainCompletedResultSchema,
  brainDialogEntrySchema,
  brainFailedResultSchema,
  brainGetSessionPayloadSchema,
  brainMemorySyncedPayloadSchema,
  brainPlannedActionsResponseSchema,
  brainSetSyncPayloadSchema,
  brainSignalCommandSchema,
  brainStepResultSummarySchema,
  brainSyncUpdatedResultSchema,
  brainTurnPayloadSchema,
} from './schema.mjs';

export type BrainDialogEntry = z.infer<typeof brainDialogEntrySchema>;
export type BrainTurnPayload = z.infer<typeof brainTurnPayloadSchema>;
export type BrainCancelPayload = z.infer<typeof brainCancelPayloadSchema>;
export type BrainSetSyncPayload = z.infer<typeof brainSetSyncPayloadSchema>;
export type BrainSyncUpdatedResult = z.infer<typeof brainSyncUpdatedResultSchema>;
export type BrainGetSessionPayload = z.infer<typeof brainGetSessionPayloadSchema>;
export type BrainMemorySyncedPayload = z.infer<typeof brainMemorySyncedPayloadSchema>;
export type BrainAction = z.infer<typeof brainActionSchema>;
export type BrainPlannedActionsResponse = z.infer<typeof brainPlannedActionsResponseSchema>;
export type BrainCompletedResult = z.infer<typeof brainCompletedResultSchema>;
export type BrainFailedResult = z.infer<typeof brainFailedResultSchema>;
export type BrainAnalysisResponse = z.infer<typeof brainAnalysisResponseSchema>;
export type BrainAssistedFilterContinuation = z.infer<typeof brainAssistedFilterContinuationSchema>;
export type BrainStepResultSummary = z.infer<typeof brainStepResultSummarySchema>;
export type BrainSignalCommand = z.infer<typeof brainSignalCommandSchema>;
export type BrainBody = z.infer<typeof brainBodySchema>;
