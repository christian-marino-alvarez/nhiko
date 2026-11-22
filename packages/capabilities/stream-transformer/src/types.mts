import type { z } from 'zod';
import type {
  streamTransformerParsedToolCallSchema,
  streamTransformerPayloadSchema,
  streamTransformerTransformedResultSchema,
  streamTransformerIntentResultSchema,
  streamTransformerActionsResultSchema,
  streamTransformerErrorResultSchema,
  streamTransformerBodySchema,
} from './schema.mjs';

export type StreamTransformerParsedToolCall = z.infer<typeof streamTransformerParsedToolCallSchema>;
export type StreamTransformerPayload = z.infer<typeof streamTransformerPayloadSchema>;
export type StreamTransformerTransformedResult = z.infer<typeof streamTransformerTransformedResultSchema>;
export type StreamTransformerIntentResult = z.infer<typeof streamTransformerIntentResultSchema>;
export type StreamTransformerActionsResult = z.infer<typeof streamTransformerActionsResultSchema>;
export type StreamTransformerErrorResult = z.infer<typeof streamTransformerErrorResultSchema>;
export type StreamTransformerBody = z.infer<typeof streamTransformerBodySchema>;
export * from './json-demux.mjs';

