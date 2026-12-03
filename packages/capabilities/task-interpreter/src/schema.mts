import { z } from 'zod';

export const interpreterStepResultSchema = z.object({
  stepId: z.string().min(1),
  action: z.string().min(1),
  ok: z.boolean(),
  summary: z.string(),
  data: z.record(z.string(), z.unknown()).optional(),
  mediaDataUrl: z.string().optional(),
  hasPresentableOutput: z.boolean().optional(),
  shortCircuit: z.boolean().optional(),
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
  modality: z.enum(['text', 'multimodal']),
  combinedSummary: z.string(),
  mediaDataUrl: z.string().optional(),
  results: z.array(interpreterStepResultSchema),
  timestamp: z.number(),
});

export const taskInterpreterInterpretedSchema = z.object({
  taskId: z.string().min(1),
  spokenSummary: z.string(),
  facts: z.string(),
  timestamp: z.number(),
});

export const taskInterpreterBodySchema = z.object({
  activeTaskId: z.string().nullable(),
  activeGoal: z.string().nullable(),
  pendingNoop: taskInterpreterNoopSchema.nullable(),
  noopEventId: z.number(),
  pendingReady: taskInterpreterReadySchema.nullable(),
  readyEventId: z.number(),
  pendingInterpreted: taskInterpreterInterpretedSchema.nullable(),
  interpretedEventId: z.number(),
});
