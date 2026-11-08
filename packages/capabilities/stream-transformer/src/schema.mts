import { z } from 'zod';

export const streamTransformerParsedToolCallSchema = z.object({
  tool: z.string(),
  arguments: z.record(z.string(), z.unknown()),
  supported: z.boolean(),
  rawCallText: z.string().optional(),
});

export const streamTransformerPayloadSchema = z.object({
  chunk: z.string(),
  accumulated: z.string().optional(),
  done: z.boolean().optional(),
  streamId: z.string().optional(),
  expectToolCall: z.boolean().optional(),
});

export const streamTransformerChunkResultSchema = z.object({
  deltaText: z.string(),
  accumulatedText: z.string(),
  isDone: z.boolean(),
  streamId: z.string().optional(),
  detectedToolCall: streamTransformerParsedToolCallSchema.optional(),
});

export const streamTransformerCompleteResultSchema = z.object({
  accumulatedText: z.string(),
  streamId: z.string().optional(),
  detectedToolCall: streamTransformerParsedToolCallSchema.optional(),
});

export const streamTransformerErrorResultSchema = z.object({
  operation: z.string(),
  message: z.string(),
  code: z.string().optional(),
  streamId: z.string().optional(),
});

export const streamTransformerBodySchema = z.object({
  activeStreamId: z.string().optional(),
  accumulatedText: z.string().optional(),
  parsedToolCall: streamTransformerParsedToolCallSchema.optional(),
  isComplete: z.boolean().optional(),
  lastError: streamTransformerErrorResultSchema.optional(),
});

