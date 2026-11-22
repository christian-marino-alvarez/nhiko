import { z } from 'zod';

export const streamTransformerParsedToolCallSchema = z.object({
  tool: z.string(),
  arguments: z.record(z.string(), z.unknown()),
  supported: z.boolean(),
  rawCallText: z.string().optional(),
});

export const streamTransformerPayloadSchema = z.object({
  chunk: z.string().optional(),
  accumulated: z.string().optional(),
  done: z.boolean().optional(),
  streamId: z.string().optional(),
  expectToolCall: z.boolean().optional(),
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
  purpose: z.string(),
  context: z.string(),
  workflowState: z.enum(['analize', 'speak', 'navigate', 'interaction']).optional(),
  state: z
    .object({
      name: z.enum(['analize', 'speak', 'navigate', 'interaction']),
      status: z.enum(['pending', 'ready', 'done', 'blocked']),
      transition: z.enum(['analize', 'speak', 'navigate', 'interaction']).nullable(),
    })
    .optional(),
  requirements: z.record(z.string(), z.unknown()).optional(),
});

export const streamTransformerActionsResultSchema = z.object({
  actions: z.array(z.record(z.string(), z.unknown())),
  streamId: z.string().optional(),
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
  transformedEventId: z.number().optional(),
  pendingTransformedResult: streamTransformerTransformedResultSchema.optional(),
  intentEventId: z.number().optional(),
  pendingIntentResult: streamTransformerIntentResultSchema.optional(),
  actionsEventId: z.number().optional(),
  pendingActionsResult: streamTransformerActionsResultSchema.optional(),
});

