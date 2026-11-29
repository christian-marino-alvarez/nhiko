import type { z } from 'zod';
import type {
  dispatcherActiveCallSchema,
  dispatcherBodySchema,
  dispatcherCancelPayloadSchema,
  dispatcherCompletedResultSchema,
  dispatcherExecutePayloadSchema,
  dispatcherFailedResultSchema,
  dispatcherToolDescriptorSchema,
  dispatcherToolNameSchema,
} from './schema.mjs';

export type DispatcherToolName = z.infer<typeof dispatcherToolNameSchema>;
export type DispatcherToolDescriptor = z.infer<typeof dispatcherToolDescriptorSchema>;
export type DispatcherExecutePayload = z.infer<typeof dispatcherExecutePayloadSchema>;
export type DispatcherCancelPayload = z.infer<typeof dispatcherCancelPayloadSchema>;
export type DispatcherCompletedResult = z.infer<typeof dispatcherCompletedResultSchema>;
export type DispatcherFailedResult = z.infer<typeof dispatcherFailedResultSchema>;
export type DispatcherActiveCall = z.infer<typeof dispatcherActiveCallSchema>;
export type DispatcherBody = z.infer<typeof dispatcherBodySchema>;
