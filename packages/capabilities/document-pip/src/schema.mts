import { z } from 'zod';

export const transcriptDeltaSchema = z.object({
  delta: z.string(),
  text: z.string().optional(),
  accumulated: z.string().optional(),
  preview: z.string().optional(),
  isFinal: z.boolean(),
  timestamp: z.number().optional(),
});

export const openPayloadSchema = z.object({
  width: z.number().optional().default(380),
  height: z.number().optional().default(480),
  title: z.string().optional(),
  assistantGreeting: z.string().optional(),
  requirements: z.record(z.string(), z.unknown()).optional(),
});

export const updatePayloadSchema = z.object({
  transcriptChunk: transcriptDeltaSchema.optional(),
  transcriptStream: z.custom<ReadableStream<any>>((val) => {
    return Boolean(val && typeof val === 'object' && 'getReader' in (val as any));
  }).optional(),
  assistantText: z.string().optional(),
  statusText: z.string().optional(),
  requirements: z.record(z.string(), z.unknown()).optional(),
});

export const closePayloadSchema = z.object({
  reason: z.string().optional(),
}).optional();

export const openedResultSchema = z.object({
  width: z.number(),
  height: z.number(),
});

export const updatedResultSchema = z.object({
  lines: z.array(z.string()),
  activeText: z.string().optional(),
});

export const closedResultSchema = z.object({
  reason: z.string().optional(),
});

export const errorSchema = z.object({
  error: z.string(),
});

export const documentPipBodySchema = z.object({
  isOpen: z.boolean().optional(),
  lines: z.array(z.string()).optional(),
  currentInterim: z.string().optional(),
});

