import { z } from 'zod';
import { isReadableStreamLike } from './helpers.mjs';

export const speechRecognitionStartPayloadSchema = z
  .object({
    lang: z.string().optional(),
    continuous: z.boolean().optional(),
    interimResults: z.boolean().optional(),
    maxAlternatives: z.number().optional(),
    skipMicProbe: z.boolean().optional(),
  })
  .optional();

export const speechRecognitionStopPayloadSchema = z.object({}).optional();

export const speechRecognitionAbortPayloadSchema = z.object({}).optional();

export const speechRecognitionSuspendPayloadSchema = z.object({}).optional();

export const speechRecognitionResumePayloadSchema = z
  .object({
    force: z.boolean().optional(),
    reason: z.string().optional(),
  })
  .optional();

export const speechRecognitionRawChunkResultSchema = z.object({
  delta: z.string(),
  text: z.string().optional(),
  isFinal: z.boolean(),
  timestamp: z.number(),
});

export const speechRecognitionSegmentEventSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('segment'),
    final: z.string(),
    interim: z.string(),
    hasFinal: z.boolean(),
    timestamp: z.number(),
  }),
  z.object({
    kind: z.literal('reset'),
  }),
  z.object({
    kind: z.literal('discard'),
  }),
]);

export const speechRecognitionStreamResultSchema = z.object({
  stream: z.custom<ReadableStream>(
    isReadableStreamLike,
    { message: 'Debe ser una instancia de ReadableStream' }
  ),
  lang: z.string().optional(),
});

export const speechRecognitionStartedResultSchema = z.object({
  lang: z.string(),
  continuous: z.boolean(),
  interimResults: z.boolean(),
});

export const speechRecognitionStoppedResultSchema = z.object({
  reason: z.string().optional(),
});

export const speechRecognitionSuspendedResultSchema = z.object({
  timestamp: z.number(),
});

export const speechRecognitionResumedResultSchema = z.object({
  timestamp: z.number(),
});

export const speechRecognitionErrorResultSchema = z.object({
  error: z.string(),
  message: z.string().optional(),
});

export const speechRecognitionBodySchema = z.object({
  status: z.enum(['idle', 'listening', 'suspended', 'stopped', 'error']).optional(),
  lang: z.string().optional(),
  continuous: z.boolean().optional(),
  interimResults: z.boolean().optional(),
  lastRawChunk: speechRecognitionRawChunkResultSchema.optional(),
  lastError: z.string().optional(),
});
