import { z } from 'zod';

export const hearingPreparePayloadSchema = z.object({}).optional();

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
  stream: z.custom<ReadableStream<string>>(),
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
  stream: z.custom<ReadableStream>(),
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
  vadPrepared: z.boolean().optional(),
  pendingVadPrepare: z.object({ timestamp: z.number() }).nullable().optional(),
  isListening: z.boolean().optional(),
  pendingStart: z.boolean().optional(),
  currentVadTtsMode: z.boolean().optional(),
  isAssistantSpeaking: z.boolean().optional(),
  isWebSpeechSuspended: z.boolean().optional(),
  stopMode: z.enum(['stop', 'abort']).optional(),
  requestedLang: z.string().optional(),
  requestedContinuous: z.boolean().optional(),
  requestedInterimResults: z.boolean().optional(),
  requestedMaxAlternatives: z.number().optional(),
  requestedDeviceId: z.string().optional(),
  pendingVadStart: z
    .object({
      ttsActive: z.boolean(),
      deviceId: z.string().optional(),
      timestamp: z.number(),
    })
    .nullable()
    .optional(),
  pendingVadStop: z.object({ timestamp: z.number() }).nullable().optional(),
  pendingVadMode: z
    .object({
      ttsActive: z.boolean(),
      timestamp: z.number(),
    })
    .nullable()
    .optional(),
  pendingSttStart: z
    .object({
      lang: z.string(),
      continuous: z.boolean(),
      interimResults: z.boolean(),
      maxAlternatives: z.number(),
      skipMicProbe: z.boolean().optional(),
      timestamp: z.number(),
    })
    .nullable()
    .optional(),
  pendingSttStop: z
    .object({
      mode: z.enum(['stop', 'abort']),
      timestamp: z.number(),
    })
    .nullable()
    .optional(),
  pendingSttSuspend: z.object({ timestamp: z.number() }).nullable().optional(),
  pendingSttResume: z.object({ timestamp: z.number() }).nullable().optional(),
  pendingSemanticConfig: z
    .object({
      isListening: z.boolean().optional(),
      lang: z.string().optional(),
      isWebSpeechSuspended: z.boolean().optional(),
      resetTimers: z.boolean().optional(),
      timestamp: z.number(),
    })
    .nullable()
    .optional(),
  pendingAttachStream: z
    .object({
      stream: z.custom<ReadableStream>(),
      lang: z.string(),
      timestamp: z.number(),
    })
    .nullable()
    .optional(),
  pendingFeedSpoken: z
    .object({
      payload: z.object({
        text: z.string().optional(),
        isSpeaking: z.boolean().optional(),
        durationMs: z.number().optional(),
        timestamp: z.number().optional(),
      }),
      timestamp: z.number(),
    })
    .nullable()
    .optional(),
  pendingBargeIn: z
    .object({
      payload: z.record(z.string(), z.unknown()),
      timestamp: z.number(),
    })
    .nullable()
    .optional(),
  pendingScheduleResume: z.object({ timestamp: z.number() }).nullable().optional(),
  pendingCancelResume: z.object({ timestamp: z.number() }).nullable().optional(),
  pendingSemanticStop: z.object({ timestamp: z.number() }).nullable().optional(),
  pendingError: z
    .object({
      operation: z.string(),
      message: z.string(),
      timestamp: z.number(),
    })
    .nullable()
    .optional(),
});
