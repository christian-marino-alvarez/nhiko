import { z } from 'zod';

export const interpreterStepResultSchema = z.object({
  stepId: z.string().min(1),
  action: z.string().min(1),
  ok: z.boolean(),
  summary: z.string(),
  data: z.record(z.string(), z.unknown()).optional(),
  hasPresentableOutput: z.boolean().optional(),
});

export const taskInterpreterEvaluatePayloadSchema = z.object({
  taskId: z.string().min(1),
  goal: z.string(),
  results: z.array(interpreterStepResultSchema),
});

export const taskInterpreterParsePayloadSchema = z.object({
  taskId: z.string().min(1),
  rawOutput: z.string(),
});

export const taskInterpreterNoopSchema = z.object({
  taskId: z.string().min(1),
  goal: z.string(),
  combinedSummary: z.string(),
  timestamp: z.number(),
});

export const taskInterpreterReadySchema = z.object({
  taskId: z.string().min(1),
  goal: z.string(),
  modality: z.literal('text'),
  combinedSummary: z.string(),
  results: z.array(interpreterStepResultSchema),
  timestamp: z.number(),
});

export const interpreterVisualElementSchema = z.object({
  label: z.string(),
  kind: z.string(),
  x: z.number().min(0).max(1000),
  y: z.number().min(0).max(1000),
});

export const taskInterpreterInterpretedSchema = z.object({
  taskId: z.string().min(1),
  facts: z.string(),
  elements: z.array(interpreterVisualElementSchema).max(24).optional(),
  needsFullText: z.boolean().optional(),
  timestamp: z.number(),
});

export const taskInterpreterBodySchema = z.object({
  activeTaskId: z.string().nullable(),
  activeGoal: z.string().nullable(),
  pendingNoop: taskInterpreterNoopSchema.nullable(),
  pendingReady: taskInterpreterReadySchema.nullable(),
  pendingInterpreted: taskInterpreterInterpretedSchema.nullable(),
});
