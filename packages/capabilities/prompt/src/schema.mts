import { z } from 'zod';

export const jsonSchema = z.record(z.string(), z.unknown());

export const contractSchema = z.union([
  z.instanceof(z.ZodType),
  jsonSchema,
]);

export const readableStreamSchema = z.custom<ReadableStream<unknown>>(
  (val) => typeof ReadableStream !== 'undefined' && val instanceof ReadableStream,
);

export const metricsSchema = z.object({
  inputUsage: z.number(),
  inputQuota: z.number(),
  latencyMs: z.number(),
});

export const inferPayloadSchema = z.object({
  id: z.string().optional(),
  purpose: z.string().min(1),
  intention: z.string().optional(),
  goal: z.string().optional(),
  limits: z.array(z.string()).optional(),
  imagination: z.number().optional(),
  topK: z.number().optional(),
  context: z.record(z.string(), z.unknown()).optional(),
  outputSchema: contractSchema.optional(),
});

export const inferStreamPayloadSchema = z.object({
  id: z.string().optional(),
  stream: readableStreamSchema,
  purpose: z.string().min(1),
  intention: z.string().optional(),
  goal: z.string().optional(),
  limits: z.array(z.string()).optional(),
  imagination: z.number().optional(),
  topK: z.number().optional(),
  context: z.record(z.string(), z.unknown()).optional(),
  outputSchema: contractSchema.optional(),
});

export const streamChunkPayloadSchema = z.object({
  id: z.string().optional(),
  text: z.string().min(1),
  accumulatedText: z.string().min(1),
  isFinalChunk: z.boolean(),
  chunkIndex: z.number().int().min(0),
  context: z.record(z.string(), z.unknown()).optional(),
});

export const inferResultSchema = z.object({
  id: z.string().optional(),
  response: z.string(),
  data: z.unknown().optional(),
  alreadySpoken: z.boolean().optional(),
  context: z.record(z.string(), z.unknown()).optional(),
  metrics: metricsSchema.optional(),
});

export const downloadPayloadSchema = z.object({
  imagination: z.number().optional(),
  topK: z.number().optional(),
});

export const downloadProgressPayloadSchema = z.object({
  loaded: z.number().min(0).max(1),
  percent: z.number().min(0).max(100),
});

export const availabilityPayloadSchema = z.object({
  availability: z.enum(['available', 'downloadable', 'downloading', 'unavailable']),
});

export const abortPayloadSchema = z.object({
  id: z.string().optional(),
});

export const errorPayloadSchema = z.object({
  id: z.string().optional(),
  error: z.string(),
  context: z.record(z.string(), z.unknown()).optional(),
});

export const bodySchema = z.object({
  id: z.string().optional(),
  context: z.string().optional(),
  imagination: z.number().optional(),
  topK: z.number().optional(),
  language: z.string().optional(),
  systemInstruction: z.string().optional(),
  storageKey: z.string().optional(),
  summarizerContext: z.string().optional(),
  streamFieldName: z.string().optional(),
  memoryFieldName: z.string().optional(),
  warmupSchema: contractSchema.optional(),
  warmupPrompt: z.string().optional(),
  availability: z.string().optional(),
});

export type Metrics = z.infer<typeof metricsSchema>;
export type InferPayload = z.infer<typeof inferPayloadSchema>;
export type InferStreamPayload = z.infer<typeof inferStreamPayloadSchema>;
export type StreamChunkPayload = z.infer<typeof streamChunkPayloadSchema>;
export type InferResult = z.infer<typeof inferResultSchema>;
export type DownloadPayload = z.infer<typeof downloadPayloadSchema>;
export type DownloadProgressPayload = z.infer<typeof downloadProgressPayloadSchema>;
export type AvailabilityPayload = z.infer<typeof availabilityPayloadSchema>;
export type AbortPayload = z.infer<typeof abortPayloadSchema>;
export type ErrorPayload = z.infer<typeof errorPayloadSchema>;
export type Body = z.infer<typeof bodySchema>;
