import { z } from 'zod';

export const contextSlotSchema = z.object({
  key: z.string().min(1),
  value: z.unknown(),
  updatedAt: z.number().optional(),
  maxAgeMs: z.number().positive().optional(),
  required: z.boolean().optional(),
});

export const taskContextAnalyzePayloadSchema = z.object({
  taskId: z.string().min(1),
  goal: z.string(),
  slots: z.array(contextSlotSchema),
});

export const taskContextProvidePayloadSchema = z.object({
  taskId: z.string().min(1),
  slots: z.array(contextSlotSchema),
});

export const taskContextRefreshNeededSchema = z.object({
  taskId: z.string().min(1),
  goal: z.string(),
  missingKeys: z.array(z.string()),
  timestamp: z.number(),
});

export const taskContextReadySchema = z.object({
  taskId: z.string().min(1),
  goal: z.string(),
  context: z.record(z.string(), z.unknown()),
  timestamp: z.number(),
});

export const taskContextBodySchema = z.object({
  activeTaskId: z.string().nullable(),
  activeGoal: z.string().nullable(),
  hydratedTaskId: z.string().nullable(),
  slots: z.record(z.string(), contextSlotSchema),
  pendingRefreshNeeded: taskContextRefreshNeededSchema.nullable(),
  refreshNeededEventId: z.number(),
  pendingReady: taskContextReadySchema.nullable(),
  readyEventId: z.number(),
});
