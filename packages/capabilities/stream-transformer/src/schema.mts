import { z } from 'zod';

export const modeSchema = z.enum(['entries', 'document', 'items']);

export const identitySchema = z.object({
  sessionId: z.string().optional(),
  correlationId: z.string().optional(),
  streamId: z.string().optional(),
  context: z.unknown().optional(),
});

export const transformPayloadSchema = identitySchema.extend({
  stream: z.instanceof(ReadableStream),
  schema: z.instanceof(z.ZodType).optional(),
  mode: modeSchema.optional(),
  maxAttempts: z.number().int().nonnegative().optional(),
  timeoutMs: z.number().positive().optional(),
  maxBufferSize: z.number().int().positive().optional(),
  signal: z.custom<AbortSignal>().optional(),
});

export const transformResultSchema = identitySchema.extend({
  stream: z.instanceof(ReadableStream),
});

export const chunkResultSchema = identitySchema.extend({
  item: z.record(z.string(), z.unknown()),
  index: z.number().int().nonnegative(),
});

export const completeResultSchema = identitySchema.extend({
  total: z.number().int().nonnegative(),
  items: z.array(z.record(z.string(), z.unknown())).readonly(),
});

export const recoveryRequestSchema = identitySchema.extend({
  message: z.string(),
  requestId: z.string(),
  value: z.unknown(),
  attempt: z.number().int().positive(),
  error: z.unknown(),
  issues: z.unknown().optional(),
  acceptedKeys: z.array(z.string()).readonly().optional(),
});

export const repairPayloadSchema = z.object({
  requestId: z.string(),
  stream: z.instanceof(ReadableStream).optional(),
  error: z.unknown().optional(),
});

export const cancelPayloadSchema = z.object({
  correlationId: z.string().optional(),
  streamId: z.string().optional(),
});

export const errorResultSchema = identitySchema.extend({
  error: z.unknown(),
});

export const bodySchema = z.object({
  schema: z.instanceof(z.ZodType).optional(),
  silent: z.boolean().optional(),
});

