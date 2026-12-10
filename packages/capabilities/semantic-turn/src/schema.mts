import { z } from 'zod';

export const semanticTurnTranscriptDeltaSchema = z.object({
  delta: z.string(),
  accumulated: z.string(),
  preview: z.string().optional(),
  isFinal: z.boolean(),
  bargeIn: z.boolean().optional(),
  timestamp: z.number(),
});

export const semanticTurnConfigurePayloadSchema = z.object({
  isListening: z.boolean().optional(),
  lang: z.string().optional(),
  isWebSpeechSuspended: z.boolean().optional(),
  resetTimers: z.boolean().optional(),
});

export const semanticTurnAttachStreamPayloadSchema = z.object({
  stream: z.custom<ReadableStream>(),
  lang: z.string().optional(),
});

export const semanticTurnFeedStreamPayloadSchema = z.object({
  stream: z.custom<ReadableStream<string>>(),
});

export const semanticTurnFeedSpokenPayloadSchema = z.object({
  text: z.string().optional(),
  durationMs: z.number().optional(),
  isSpeaking: z.boolean().optional(),
  timestamp: z.number().optional(),
});

export const semanticTurnVadSpeechEventPayloadSchema = z
  .object({
    probability: z.number().optional(),
    rms: z.number().optional(),
    timestamp: z.number().optional(),
  })
  .optional();

export const semanticTurnScheduleResumePayloadSchema = z
  .object({
    delayMs: z.number().int().nonnegative().optional(),
  })
  .optional();

export const semanticTurnEmptyPayloadSchema = z.object({}).optional();

export const semanticTurnStreamResultSchema = z.object({
  stream: z.custom<ReadableStream>(),
  lang: z.string(),
});

export const semanticTurnResumeReadyResultSchema = z.object({
  timestamp: z.number(),
});

export const semanticTurnWatchdogResumeResultSchema = z.object({
  force: z.literal(true),
  reason: z.string(),
  timestamp: z.number().optional(),
});

export const semanticTurnStreamMetadataSchema = z.object({
  lang: z.string(),
  timestamp: z.number(),
});

export const semanticTurnBodySchema = z.object({
  pendingStream: semanticTurnStreamMetadataSchema.nullable(),
  pendingResumeReady: semanticTurnResumeReadyResultSchema.nullable(),
  pendingWatchdogResume: semanticTurnWatchdogResumeResultSchema.nullable(),
});
