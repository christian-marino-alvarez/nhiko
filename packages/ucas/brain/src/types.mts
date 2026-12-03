import type { z } from 'zod';
import type {
  brainActionSchema,
  brainAnalysisContextSchema,
  brainAnalysisResponseSchema,
  brainBodySchema,
  brainCancelPayloadSchema,
  brainCompletedResultSchema,
  brainDialogEntrySchema,
  brainDomainToolsCatalogSchema,
  brainFailedResultSchema,
  brainGetSessionPayloadSchema,
  brainPlanResponseSchema,
  brainPublishedToolSchema,
  brainSetSyncPayloadSchema,
  brainTurnPayloadSchema,
} from './schema.mjs';

export type BrainDialogEntry = z.infer<typeof brainDialogEntrySchema>;
export type BrainTurnPayload = z.infer<typeof brainTurnPayloadSchema>;
export type BrainCancelPayload = z.infer<typeof brainCancelPayloadSchema>;
export type BrainSetSyncPayload = z.infer<typeof brainSetSyncPayloadSchema>;
export type BrainGetSessionPayload = z.infer<typeof brainGetSessionPayloadSchema>;
export type BrainAction = z.infer<typeof brainActionSchema>;
export type BrainPublishedTool = z.infer<typeof brainPublishedToolSchema>;
export type BrainDomainToolsCatalog = z.infer<typeof brainDomainToolsCatalogSchema>;
export type BrainCompletedResult = z.infer<typeof brainCompletedResultSchema>;
export type BrainFailedResult = z.infer<typeof brainFailedResultSchema>;
export type BrainAnalysisResponse = z.infer<typeof brainAnalysisResponseSchema>;
export type BrainPlanResponse = z.infer<typeof brainPlanResponseSchema>;
export type BrainAnalysisContext = z.infer<typeof brainAnalysisContextSchema>;
export type BrainBody = z.infer<typeof brainBodySchema>;
