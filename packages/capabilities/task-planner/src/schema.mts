import { z } from 'zod';
import { TASK_PLANNER_MAX_STEP_DELAY_MS } from './constants.mjs';

export const taskStepSchema = z.object({
  id: z.string().min(1),
  action: z.string().min(1),
  args: z.record(z.string(), z.unknown()).default({}),
  mutex: z.string().optional(),
  resource: z.string().optional(),
  mutates: z.boolean().optional(),
  persistOnCancel: z.boolean().optional(),
  delayMs: z.number().int().min(0).max(TASK_PLANNER_MAX_STEP_DELAY_MS).optional(),
  requiresConfirmation: z.boolean().optional(),
  confirmationGroup: z.string().min(1).optional(),
  confirmationTitle: z.string().min(1).optional(),
  confirmationSummary: z.string().optional(),
});

export const taskStepResultSchema = z.object({
  stepId: z.string().min(1),
  action: z.string().min(1),
  ok: z.boolean(),
  summary: z.string(),
  data: z.record(z.string(), z.unknown()).optional(),
  hasPresentableOutput: z.boolean().optional(),
});

export const taskPlannerCommitPayloadSchema = z.object({
  taskId: z.string().min(1),
  goal: z.string(),
  steps: z.array(taskStepSchema),
});

export const taskPlannerEnqueuePayloadSchema = z.object({
  taskId: z.string().min(1),
  goal: z.string(),
  step: taskStepSchema,
});

export const taskPlannerSealPayloadSchema = z.object({
  taskId: z.string().min(1),
});

export const taskPlannerRecordResultPayloadSchema = z.object({
  taskId: z.string().min(1),
  stepId: z.string().min(1),
  action: z.string().min(1),
  ok: z.boolean(),
  summary: z.string(),
  data: z.record(z.string(), z.unknown()).optional(),
  hasPresentableOutput: z.boolean().optional(),
});

export const taskPlannerCancelPayloadSchema = z.object({
  taskId: z.string().optional(),
  reason: z.string().optional(),
  keepPersistent: z.boolean().optional(),
});

export const taskPlannerConfirmPayloadSchema = z.object({
  taskId: z.string().min(1),
  confirmationId: z.string().min(1),
});

export const taskPlannerRejectPayloadSchema = z.object({
  taskId: z.string().min(1),
  confirmationId: z.string().min(1),
  reason: z.string().optional(),
});

export const taskPlannerConfirmationRequiredSchema = z.object({
  taskId: z.string().min(1),
  confirmationId: z.string().min(1),
  goal: z.string(),
  steps: z.array(taskStepSchema),
  title: z.string().min(1),
  summary: z.string(),
  summaries: z.array(z.string()).optional(),
  confirmationGroup: z.string().min(1).optional(),
  expiresAt: z.number(),
  timestamp: z.number(),
});

export const taskPlannerNextBatchSchema = z.object({
  taskId: z.string().min(1),
  goal: z.string(),
  steps: z.array(taskStepSchema),
  timestamp: z.number(),
});

export const taskPlannerCompletedSchema = z.object({
  taskId: z.string().min(1),
  goal: z.string(),
  status: z.enum(['completed', 'short_circuited', 'failed', 'empty']),
  results: z.array(taskStepResultSchema),
  timestamp: z.number(),
});

export const taskPlannerCancelledSchema = z.object({
  taskId: z.string(),
  reason: z.string().optional(),
  retainedSteps: z.array(taskStepSchema),
  timestamp: z.number(),
});

export const taskPlannerBodySchema = z.object({
  taskId: z.string().nullable(),
  goal: z.string().nullable(),
  phase: z.enum(['idle', 'executing', 'awaiting_confirmation', 'completed']),
  streamOpen: z.boolean(),
  approvedConfirmationGroups: z.array(z.string()),
  activeConfirmation: taskPlannerConfirmationRequiredSchema.nullable(),
  inFlightSteps: z.array(taskStepSchema),
  pendingSteps: z.array(taskStepSchema),
  collectedResults: z.array(taskStepResultSchema),
  pendingNextBatch: taskPlannerNextBatchSchema.nullable(),
  stagedDelayedBatch: taskPlannerNextBatchSchema.nullable(),
  pendingConfirmation: taskPlannerConfirmationRequiredSchema.nullable(),
  pendingCompleted: taskPlannerCompletedSchema.nullable(),
  pendingCancelled: taskPlannerCancelledSchema.nullable(),
});
