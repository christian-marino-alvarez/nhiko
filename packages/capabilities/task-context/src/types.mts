import type { z } from 'zod';
import type {
  contextSlotSchema,
  taskContextAnalyzePayloadSchema,
  taskContextBodySchema,
  taskContextProvidePayloadSchema,
  taskContextReadySchema,
  taskContextRefreshNeededSchema,
} from './schema.mjs';

export type ContextSlot = z.infer<typeof contextSlotSchema>;
export type TaskContextAnalyzePayload = z.infer<typeof taskContextAnalyzePayloadSchema>;
export type TaskContextProvidePayload = z.infer<typeof taskContextProvidePayloadSchema>;
export type TaskContextRefreshNeeded = z.infer<typeof taskContextRefreshNeededSchema>;
export type TaskContextReady = z.infer<typeof taskContextReadySchema>;
export type TaskContextBody = z.infer<typeof taskContextBodySchema>;
