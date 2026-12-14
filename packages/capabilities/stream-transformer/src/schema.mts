import { z } from 'zod';

export const streamFieldChunkSchema = z.object({
  key: z.string(),
  delta: z.string().optional(),
  value: z.unknown().optional(),
  item: z.unknown().optional(),
  index: z.number().int().nonnegative().optional(),
  done: z.boolean(),
  isFallback: z.boolean().optional(),
});

export const streamTransformerPayloadSchema = z.object({
  stream: z.custom<ReadableStream<string> | AsyncIterable<string>>(),
  schema: z.record(z.string(), z.unknown()).optional(),
  streamId: z.string().optional(),
  emitFields: z.boolean().optional(),
  emitItemKeys: z.array(z.string().min(1)).optional(),
});

export const streamTransformerTransformedResultSchema = z.object({
  stream: z.custom<ReadableStream<z.infer<typeof streamFieldChunkSchema>>>(),
  streamId: z.string().optional(),
  timestamp: z.number().optional(),
});

export const streamTransformerItemResultSchema = z.object({
  key: z.string(),
  item: z.unknown(),
  index: z.number().int().nonnegative(),
  streamId: z.string().optional(),
  timestamp: z.number(),
});

export const streamTransformerFieldsResultSchema = z.object({
  fields: z.record(z.string(), z.unknown()),
  streamId: z.string().optional(),
  timestamp: z.number().optional(),
});

export const streamTransformerErrorResultSchema = z.object({
  operation: z.string(),
  message: z.string(),
  code: z.string().optional(),
  streamId: z.string().optional(),
});

export const streamTransformerGatePayloadSchema = z.object({
  stream: z.custom<ReadableStream<unknown>>(),
  key: z.string().optional(),
  streamId: z.string().optional(),
  allowEmit: z.boolean().optional(),
  timestamp: z.number().optional(),
});

export const streamTransformerDropPayloadSchema = z.object({
  streamId: z.string().optional(),
  reason: z.string().optional(),
  timestamp: z.number().optional(),
});

export const streamTransformerGatedResultSchema = z.object({
  stream: z.custom<ReadableStream<string>>(),
  streamId: z.string(),
  timestamp: z.number(),
});

export const streamTransformerCompletedResultSchema = z.object({
  text: z.string(),
  fields: z.record(z.string(), z.unknown()).optional(),
  streamId: z.string(),
  timestamp: z.number(),
});

export const streamTransformerBodySchema = z.object({
  activeStreamId: z.string().optional(),
  lastError: streamTransformerErrorResultSchema.nullable(),
  pendingTransformedResult: streamTransformerTransformedResultSchema.nullable(),
  pendingItemResult: streamTransformerItemResultSchema.nullable(),
  pendingFieldsResult: streamTransformerFieldsResultSchema.nullable(),
  pendingGatedResult: streamTransformerGatedResultSchema.nullable(),
  pendingCompletedResult: streamTransformerCompletedResultSchema.nullable(),
});
