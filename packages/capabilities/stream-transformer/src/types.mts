import type { z } from 'zod';
import type {
  streamFieldChunkSchema,
  streamTransformerBodySchema,
  streamTransformerCompletedResultSchema,
  streamTransformerDropPayloadSchema,
  streamTransformerErrorResultSchema,
  streamTransformerFieldsResultSchema,
  streamTransformerGatePayloadSchema,
  streamTransformerGatedResultSchema,
  streamTransformerItemResultSchema,
  streamTransformerPayloadSchema,
  streamTransformerTransformedResultSchema,
} from './schema.mjs';

export type StreamFieldChunk = z.infer<typeof streamFieldChunkSchema>;
export type StreamTransformerPayload = z.infer<typeof streamTransformerPayloadSchema>;
export type StreamTransformerGatePayload = z.infer<typeof streamTransformerGatePayloadSchema>;
export type StreamTransformerDropPayload = z.infer<typeof streamTransformerDropPayloadSchema>;
export type StreamTransformerTransformedResult = z.infer<
  typeof streamTransformerTransformedResultSchema
>;
export type StreamTransformerItemResult = z.infer<typeof streamTransformerItemResultSchema>;
export type StreamTransformerFieldsResult = z.infer<typeof streamTransformerFieldsResultSchema>;
export type StreamTransformerGatedResult = z.infer<typeof streamTransformerGatedResultSchema>;
export type StreamTransformerCompletedResult = z.infer<
  typeof streamTransformerCompletedResultSchema
>;
export type StreamTransformerErrorResult = z.infer<typeof streamTransformerErrorResultSchema>;
export type StreamTransformerBody = z.infer<typeof streamTransformerBodySchema>;
export type * from './schema-json-stream.mjs';
