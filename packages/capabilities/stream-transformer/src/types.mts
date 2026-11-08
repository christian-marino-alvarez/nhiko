import type { z } from 'zod';
import type {
  streamTransformerParsedToolCallSchema,
  streamTransformerPayloadSchema,
  streamTransformerChunkResultSchema,
  streamTransformerCompleteResultSchema,
  streamTransformerErrorResultSchema,
  streamTransformerBodySchema,
} from './schema.mjs';

export type StreamTransformerParsedToolCall = z.infer<typeof streamTransformerParsedToolCallSchema>;
export type StreamTransformerPayload = z.infer<typeof streamTransformerPayloadSchema>;
export type StreamTransformerChunkResult = z.infer<typeof streamTransformerChunkResultSchema>;
export type StreamTransformerCompleteResult = z.infer<typeof streamTransformerCompleteResultSchema>;
export type StreamTransformerErrorResult = z.infer<typeof streamTransformerErrorResultSchema>;
export type StreamTransformerBody = z.infer<typeof streamTransformerBodySchema>;

