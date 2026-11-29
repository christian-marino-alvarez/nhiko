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
    { message: 'Must be a ReadableStream instance' },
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
    { message: 'Must be a ReadableStream instance' },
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
  pendingVadStart: z.record(z.string(), z.unknown()).nullable().optional(),
  vadStartId: z.number().int().optional(),
  vadStopId: z.number().int().optional(),
  pendingVadMode: z.object({ ttsActive: z.boolean() }).nullable().optional(),
  vadModeId: z.number().int().optional(),
  pendingSttStart: z.record(z.string(), z.unknown()).nullable().optional(),
  sttStartId: z.number().int().optional(),
  sttStopMode: z.enum(['stop', 'abort']).optional(),
  sttStopId: z.number().int().optional(),
  sttSuspendId: z.number().int().optional(),
  pendingSttResume: z.record(z.string(), z.unknown()).nullable().optional(),
  sttResumeId: z.number().int().optional(),
  pendingSemanticConfig: z.record(z.string(), z.unknown()).nullable().optional(),
  semanticConfigId: z.number().int().optional(),
  pendingAttachStream: z.record(z.string(), z.unknown()).nullable().optional(),
  attachStreamId: z.number().int().optional(),
  pendingFeedSpoken: z.record(z.string(), z.unknown()).nullable().optional(),
  feedSpokenId: z.number().int().optional(),
  pendingBargeIn: z.record(z.string(), z.unknown()).nullable().optional(),
  bargeInId: z.number().int().optional(),
  scheduleResumeId: z.number().int().optional(),
  cancelResumeId: z.number().int().optional(),
  semanticStopId: z.number().int().optional(),
  lastErrorPayload: hearingErrorResultSchema.nullable().optional(),
  errorEventId: z.number().int().optional(),
});
