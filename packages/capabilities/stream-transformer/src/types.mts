import type { z } from 'zod';
import type {
  streamStateUpdateSchema,
  streamTransformerBodySchema,
  streamTransformerErrorResultSchema,
  streamTransformerIntentResultSchema,
  streamTransformerPayloadSchema,
  streamTransformerTransformedResultSchema,
  streamWorkflowStateNameSchema,
} from './schema.mjs';

export type StreamWorkflowStateName = z.infer<typeof streamWorkflowStateNameSchema>;
export type StreamStateUpdate = z.infer<typeof streamStateUpdateSchema>;
export type StreamTransformerPayload = z.infer<typeof streamTransformerPayloadSchema>;
export type StreamTransformerTransformedResult = z.infer<
  typeof streamTransformerTransformedResultSchema
>;
export type StreamTransformerIntentResult = z.infer<typeof streamTransformerIntentResultSchema>;
export type StreamTransformerErrorResult = z.infer<typeof streamTransformerErrorResultSchema>;
export type StreamTransformerBody = z.infer<typeof streamTransformerBodySchema>;
export * from './json-demux.mjs';
