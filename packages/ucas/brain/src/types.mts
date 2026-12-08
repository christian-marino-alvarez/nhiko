import type { z } from 'zod';
import type {
  brainActionSchema,
  brainActiveGoalSchema,
  brainBodySchema,
  brainCancelPayloadSchema,
  brainCancelledResultSchema,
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
export type BrainCancelledResult = z.infer<typeof brainCancelledResultSchema>;
export type BrainPlannedActionsResponse = z.infer<typeof brainPlannedActionsResponseSchema>;
export type BrainCompletedResult = z.infer<typeof brainCompletedResultSchema>;
export type BrainFailedResult = z.infer<typeof brainFailedResultSchema>;
export type BrainStepResultSummary = z.infer<typeof brainStepResultSummarySchema>;
export type BrainSignalCommand = z.infer<typeof brainSignalCommandSchema>;
export type BrainTaskAim = z.infer<typeof brainTaskAimSchema>;
export type BrainTaskLimits = z.infer<typeof brainTaskLimitsSchema>;
export type BrainVisualElement = z.infer<typeof brainVisualElementSchema>;
export type BrainVisualEventResponse = z.infer<typeof brainVisualEventResponseSchema>;
export type BrainVisualContext = z.infer<typeof brainVisualContextSchema>;
export type BrainBody = z.infer<typeof brainBodySchema>;
