import { z } from 'zod';

export const streamStateUpdateSchema = z.object({
  brain: z.boolean().optional(),
  navigation: z.boolean().optional(),
  reasoning: z.boolean().optional(),
  pipMode: z.enum(['compact', 'expand']).optional(),
  brainAim: z.string().nullable().optional(),
  navigationAim: z.string().nullable().optional(),
  dispatcherAim: z.string().nullable().optional(),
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
  speech: z.string().optional(),
  brain: z.boolean().optional(),
  navigation: z.boolean().optional(),
  reasoning: z.boolean().optional(),
  pipMode: z.enum(['compact', 'expand']).optional(),
  brainAim: z.string().nullable().optional(),
  navigationAim: z.string().nullable().optional(),
  dispatcherAim: z.string().nullable().optional(),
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
