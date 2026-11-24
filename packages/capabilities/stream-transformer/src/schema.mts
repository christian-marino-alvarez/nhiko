import { z } from 'zod';

export const streamStateNameSchema = z.enum([
  'speech',
  'navigate',
  'interaction',
  'analyze',
  'results',
]);

export const streamStateUpdateSchema = z.object({
  gatesMet: z.array(z.string()).optional(),
  transition: streamStateNameSchema.optional(),
  purpose: z.string().optional(),
  output: z.union([z.string(), z.record(z.string(), z.unknown())]).optional(),
});

export const streamTransformerPayloadSchema = z.object({
  chunk: z.string().optional(),
  accumulated: z.string().optional(),
  done: z.boolean().optional(),
  streamId: z.string().optional(),
  expectIntent: z.boolean().optional(),
  stream: z.custom<ReadableStream<string> | AsyncIterable<string>>().optional(),
});

export const streamTransformerTransformedResultSchema = z.object({
  stream: z.custom<ReadableStream<string>>(),
  speechStream: z.custom<ReadableStream<string>>().optional(),
  chatStream: z.custom<ReadableStream<string>>().optional(),
  streamId: z.string().optional(),
});

export const streamTransformerIntentResultSchema = z.object({
  stateUpdate: streamStateUpdateSchema,
});

export const streamTransformerErrorResultSchema = z.object({
  operation: z.string(),
  message: z.string(),
  code: z.string().optional(),
  streamId: z.string().optional(),
});

export const streamTransformerBodySchema = z.object({
  activeStreamId: z.string().optional(),
  lastError: streamTransformerErrorResultSchema.optional(),
  transformedEventId: z.number().optional(),
  pendingTransformedResult: streamTransformerTransformedResultSchema.optional(),
  intentEventId: z.number().optional(),
  pendingIntentResult: streamTransformerIntentResultSchema.optional(),
});
