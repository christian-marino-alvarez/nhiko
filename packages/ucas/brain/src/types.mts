import type { z } from 'zod';
import type {
  brainActionPendingResultSchema,
  brainActionProgressResultSchema,
  brainActionSchema,
  brainActionWaitingResultSchema,
  brainActiveGoalSchema,
  brainAimTraceEventSchema,
  brainBodySchema,
  brainCancelPayloadSchema,
  brainCancelledResultSchema,
  brainCompletedResultSchema,
  brainConfirmationRequiredSchema,
  brainConfirmationResolvedSchema,
  brainConfirmationResponseSchema,
  brainDialogEntrySchema,
  brainFailedResultSchema,
  brainGetSessionPayloadSchema,
  brainMemorySyncedPayloadSchema,
  brainPageKnowledgeEventSchema,
  brainPageMemoryBandSchema,
  brainPageMemoryEntrySchema,
  brainPlannedActionsResponseSchema,
  brainPreemptedGoalSchema,
  brainPrePlanCaptureSchema,
  brainSetSyncPayloadSchema,
  brainSignalCommandSchema,
  brainStepResultSummarySchema,
  brainSyncUpdatedResultSchema,
  brainTaskAimSchema,
  brainTaskLimitsSchema,
  brainTurnPayloadSchema,
  brainVisualContextSchema,
  brainVisualElementSchema,
  brainVisualEventResponseSchema,
} from './schema.mjs';

export type BrainDialogEntry = z.infer<typeof brainDialogEntrySchema>;
export type BrainTurnPayload = z.infer<typeof brainTurnPayloadSchema>;
export type BrainCancelPayload = z.infer<typeof brainCancelPayloadSchema>;
export type BrainSetSyncPayload = z.infer<typeof brainSetSyncPayloadSchema>;
export type BrainSyncUpdatedResult = z.infer<typeof brainSyncUpdatedResultSchema>;
export type BrainGetSessionPayload = z.infer<typeof brainGetSessionPayloadSchema>;
export type BrainMemorySyncedPayload = z.infer<typeof brainMemorySyncedPayloadSchema>;
export type BrainAction = z.infer<typeof brainActionSchema>;
export type BrainActiveGoal = z.infer<typeof brainActiveGoalSchema>;
export type BrainActionWaitingResult = z.infer<typeof brainActionWaitingResultSchema>;
export type BrainActionProgressResult = z.infer<typeof brainActionProgressResultSchema>;
export type BrainActionPendingResult = z.infer<typeof brainActionPendingResultSchema>;
export type BrainAimTraceEvent = z.infer<typeof brainAimTraceEventSchema>;
export type BrainPreemptedGoal = z.infer<typeof brainPreemptedGoalSchema>;
export type BrainCancelledResult = z.infer<typeof brainCancelledResultSchema>;
export type BrainPlannedActionsResponse = z.infer<typeof brainPlannedActionsResponseSchema>;
export type BrainCompletedResult = z.infer<typeof brainCompletedResultSchema>;
export type BrainConfirmationRequired = z.infer<typeof brainConfirmationRequiredSchema>;
export type BrainConfirmationResolved = z.infer<typeof brainConfirmationResolvedSchema>;
export type BrainConfirmationResponse = z.infer<typeof brainConfirmationResponseSchema>;
export type BrainFailedResult = z.infer<typeof brainFailedResultSchema>;
export type BrainStepResultSummary = z.infer<typeof brainStepResultSummarySchema>;
export type BrainSignalCommand = z.infer<typeof brainSignalCommandSchema>;
export type BrainPrePlanCapture = z.infer<typeof brainPrePlanCaptureSchema>;
export type BrainTaskAim = z.infer<typeof brainTaskAimSchema>;
export type BrainTaskLimits = z.infer<typeof brainTaskLimitsSchema>;
export type BrainVisualElement = z.infer<typeof brainVisualElementSchema>;
export type BrainVisualEventResponse = z.infer<typeof brainVisualEventResponseSchema>;
export type BrainVisualContext = z.infer<typeof brainVisualContextSchema>;
export type BrainPageMemoryBand = z.infer<typeof brainPageMemoryBandSchema>;
export type BrainPageMemoryEntry = z.infer<typeof brainPageMemoryEntrySchema>;
export type BrainPageKnowledgeEvent = z.infer<typeof brainPageKnowledgeEventSchema>;
export type BrainBody = z.infer<typeof brainBodySchema>;
