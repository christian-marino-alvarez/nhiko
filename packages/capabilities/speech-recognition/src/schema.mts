import { z } from 'zod';

export const speechRecognitionStartPayloadSchema = z
  .object({
    lang: z.string().optional(),
    continuous: z.boolean().optional(),
    interimResults: z.boolean().optional(),
    maxAlternatives: z.number().optional(),
  })
  .optional();

export const speechRecognitionStopPayloadSchema = z.object({}).optional();

export const speechRecognitionAbortPayloadSchema = z.object({}).optional();

export const speechRecognitionFeedSpokenPayloadSchema = z
  .object({
    text: z.string().optional(),
    isSpeaking: z.boolean().optional(),
    durationMs: z.number().optional(),
    timestamp: z.number().optional(),
  })
  .optional();

export const speechRecognitionFeedStreamPayloadSchema = z.object({
  stream: z.custom<ReadableStream<string>>(
    (val) => typeof val === 'object' && val !== null && 'getReader' in val,
    { message: 'Debe ser una instancia de ReadableStream' }
  ),
});

export const speechRecognitionChunkResultSchema = z.object({
  delta: z.string(),
  text: z.string().optional(),
  accumulated: z.string().optional(),
  preview: z.string().optional(),
  isFinal: z.boolean(),
  timestamp: z.number(),
});

export const speechRecognitionRawChunkResultSchema = speechRecognitionChunkResultSchema;

export const transcriptDeltaSchema = z.object({
  delta: z.string(),
  accumulated: z.string(),
  preview: z.string().optional(),
  isFinal: z.boolean(),
  /** Voz del usuario (tras cancelación de eco) detectada con el TTS activo: el consumidor debe detener la locución */
  bargeIn: z.boolean().optional(),
  timestamp: z.number(),
});

export const speechRecognitionStreamResultSchema = z.object({
  stream: z.custom<ReadableStream>(
    (val) => typeof val === 'object' && val !== null && 'getReader' in val,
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

export const speechRecognitionErrorResultSchema = z.object({
  error: z.string(),
  message: z.string().optional(),
});

export const speechRecognitionBodySchema = z.object({
  status: z.enum(['idle', 'listening', 'stopped', 'error']).optional(),
  lang: z.string().optional(),
  continuous: z.boolean().optional(),
  interimResults: z.boolean().optional(),
  lastRawChunk: speechRecognitionRawChunkResultSchema.optional(),
  lastDelta: transcriptDeltaSchema.optional(),
  lastError: z.string().optional(),
});
