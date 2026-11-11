import { z } from 'zod';

export const hearingStartPayloadSchema = z
  .object({
    lang: z.string().optional(),
    continuous: z.boolean().optional(),
    interimResults: z.boolean().optional(),
    maxAlternatives: z.number().optional(),
    deviceId: z.string().optional(),
  })
  .optional();

export const hearingStopPayloadSchema = z.object({}).optional();

export const hearingAbortPayloadSchema = z.object({}).optional();

export const hearingFeedSpokenPayloadSchema = z
  .object({
    text: z.string().optional(),
    isSpeaking: z.boolean().optional(),
    durationMs: z.number().optional(),
    timestamp: z.number().optional(),
  })
  .optional();

export const hearingFeedStreamPayloadSchema = z.object({
  stream: z.custom<ReadableStream<string>>(
    (val) => typeof val === 'object' && val !== null && 'getReader' in val,
    { message: 'Debe ser una instancia de ReadableStream' }
  ),
});

export const transcriptDeltaSchema = z.object({
  delta: z.string(),
  accumulated: z.string(),
  preview: z.string().optional(),
  isFinal: z.boolean(),
  bargeIn: z.boolean().optional(),
  timestamp: z.number(),
});

export const hearingStreamResultSchema = z.object({
  stream: z.custom<ReadableStream>(
    (val) => typeof val === 'object' && val !== null && 'getReader' in val,
    { message: 'Debe ser una instancia de ReadableStream' }
  ),
  lang: z.string().optional(),
});

export const hearingStartedResultSchema = z.object({
  lang: z.string(),
  vadActive: z.boolean(),
});

export const hearingStoppedResultSchema = z.object({
  reason: z.string().optional(),
});

export const hearingErrorResultSchema = z.object({
  error: z.string(),
  message: z.string().optional(),
});

export const hearingBodySchema = z.object({
  status: z.enum(['idle', 'listening', 'stopped', 'error']).optional(),
  lang: z.string().optional(),
  vadActive: z.boolean().optional(),
  lastError: z.string().optional(),
});

