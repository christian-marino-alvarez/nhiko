import { z } from 'zod';

export const streamPipelineConfigurePayloadSchema = z.object({
  initialPaused: z.boolean().optional(),
  maxBuffered: z.number().int().positive().optional(),
  transformTimeoutMs: z.number().int().positive().optional(),
  writeTimeoutMs: z.number().int().positive().optional(),
});

export const streamPipelineEnqueuePayloadSchema = z.object({
  item: z.unknown(),
  coalesceKey: z.string().optional(),
  priority: z.number().optional(),
});

export const streamPipelineTransformedPayloadSchema = z.object({
  id: z.string().min(1),
  output: z.unknown().optional(),
  skip: z.boolean().optional(),
});

export const streamPipelineWrittenPayloadSchema = z.object({
  id: z.string().min(1),
});

export const streamPipelineFailPayloadSchema = z.object({
  id: z.string().min(1),
  stage: z.enum(['transform', 'write']).optional(),
  reason: z.string().optional(),
});

export const streamPipelineControlPayloadSchema = z.object({
  reason: z.string().optional(),
  timestamp: z.number().optional(),
});

export const streamPipelineProcessEventSchema = z.object({
  id: z.string(),
  item: z.unknown(),
  timestamp: z.number(),
});

export const streamPipelineWriteEventSchema = z.object({
  id: z.string(),
  output: z.unknown(),
  timestamp: z.number(),
});

export const streamPipelineDrainedEventSchema = z.object({
  id: z.string(),
  skipped: z.boolean(),
  timestamp: z.number(),
});

export const streamPipelineErrorEventSchema = z.object({
  id: z.string().optional(),
  operation: z.string(),
  message: z.string(),
  timestamp: z.number(),
});

export const streamPipelineBodySchema = z.object({
  configured: z.boolean(),
  paused: z.boolean(),
  pendingProcess: streamPipelineProcessEventSchema.nullable(),
  pendingWrite: streamPipelineWriteEventSchema.nullable(),
  pendingDrained: streamPipelineDrainedEventSchema.nullable(),
  pendingError: streamPipelineErrorEventSchema.nullable(),
});
