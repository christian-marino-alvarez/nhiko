import type { z } from 'zod';
import type {
  dispatcherActiveCallSchema,
  dispatcherBodySchema,
  dispatcherCancelPayloadSchema,
  dispatcherCompletedResultSchema,
  dispatcherContextBundleSchema,
  dispatcherDispatchPayloadSchema,
  dispatcherFailedResultSchema,
  dispatcherPageChangedResultSchema,
  dispatcherStoreCommandSchema,
} from './schema.mjs';

export type DispatcherContextBundle = z.infer<typeof dispatcherContextBundleSchema>;
export type DispatcherDispatchPayload = z.infer<typeof dispatcherDispatchPayloadSchema>;
export type DispatcherCancelPayload = z.infer<typeof dispatcherCancelPayloadSchema>;
export type DispatcherActiveCall = z.infer<typeof dispatcherActiveCallSchema>;
export type DispatcherCompletedResult = z.infer<typeof dispatcherCompletedResultSchema>;
export type DispatcherFailedResult = z.infer<typeof dispatcherFailedResultSchema>;
export type DispatcherPageChangedResult = z.infer<typeof dispatcherPageChangedResultSchema>;
export type DispatcherStoreCommand = z.infer<typeof dispatcherStoreCommandSchema>;
export type DispatcherBody = z.infer<typeof dispatcherBodySchema>;
