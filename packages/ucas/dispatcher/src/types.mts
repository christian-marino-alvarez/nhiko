import type { z } from 'zod';
import type {
  dispatcherActiveCallSchema,
  dispatcherBodySchema,
  dispatcherCancelPayloadSchema,
  dispatcherCompletedResultSchema,
  dispatcherDispatchPayloadSchema,
  dispatcherFailedResultSchema,
  dispatcherToolNameSchema,
} from './schema.mjs';

export type DispatcherToolName = z.infer<typeof dispatcherToolNameSchema>;
export type DispatcherDispatchPayload = z.infer<typeof dispatcherDispatchPayloadSchema>;
export type DispatcherCancelPayload = z.infer<typeof dispatcherCancelPayloadSchema>;
export type DispatcherCompletedResult = z.infer<typeof dispatcherCompletedResultSchema>;
export type DispatcherFailedResult = z.infer<typeof dispatcherFailedResultSchema>;
export type DispatcherActiveCall = z.infer<typeof dispatcherActiveCallSchema>;
export type DispatcherBody = z.infer<typeof dispatcherBodySchema>;
