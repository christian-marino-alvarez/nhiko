import type { z } from 'zod';
import type {
  taskPlannerBodySchema,
  taskPlannerCancelPayloadSchema,
  taskPlannerCancelledSchema,
  taskPlannerCommitPayloadSchema,
  taskPlannerCompletedSchema,
  taskPlannerConfirmPayloadSchema,
  taskPlannerConfirmationRequiredSchema,
  taskPlannerEnqueuePayloadSchema,
  taskPlannerNextBatchSchema,
  taskPlannerRecordResultPayloadSchema,
  taskPlannerRejectPayloadSchema,
  taskPlannerSealPayloadSchema,
  taskStepResultSchema,
  taskStepSchema,
} from './schema.mjs';

export type TaskStep = z.infer<typeof taskStepSchema>;
export type TaskStepResult = z.infer<typeof taskStepResultSchema>;
export type TaskPlannerCommitPayload = z.infer<typeof taskPlannerCommitPayloadSchema>;
export type TaskPlannerEnqueuePayload = z.infer<typeof taskPlannerEnqueuePayloadSchema>;
export type TaskPlannerSealPayload = z.infer<typeof taskPlannerSealPayloadSchema>;
export type TaskPlannerRecordResultPayload = z.infer<typeof taskPlannerRecordResultPayloadSchema>;
export type TaskPlannerCancelPayload = z.infer<typeof taskPlannerCancelPayloadSchema>;
export type TaskPlannerConfirmPayload = z.infer<typeof taskPlannerConfirmPayloadSchema>;
export type TaskPlannerRejectPayload = z.infer<typeof taskPlannerRejectPayloadSchema>;
export type TaskPlannerConfirmationRequired = z.infer<typeof taskPlannerConfirmationRequiredSchema>;
export type TaskPlannerNextBatch = z.infer<typeof taskPlannerNextBatchSchema>;
export type TaskPlannerCompleted = z.infer<typeof taskPlannerCompletedSchema>;
export type TaskPlannerCancelled = z.infer<typeof taskPlannerCancelledSchema>;
export type TaskPlannerBody = z.infer<typeof taskPlannerBodySchema>;
