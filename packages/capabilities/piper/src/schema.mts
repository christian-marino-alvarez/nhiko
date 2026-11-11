import { z } from 'zod';

export const piperCheckSuitabilityPayloadSchema = z.object({
  lang: z.string().optional(),
});

export const piperPreloadPayloadSchema = z.object({
  lang: z.string().optional(),
});

export const piperCreateSessionPayloadSchema = z.object({
  lang: z.string().optional(),
  voiceId: z.string().optional(),
});

export const piperWarmPayloadSchema = z.object({
  languages: z.array(z.string()).optional(),
  lang: z.string().optional(),
});

export const piperPreparePayloadSchema = z.object({
  lang: z.string().optional(),
  voiceId: z.string().optional(),
});

export const piperVoiceItemSchema = z.object({
  id: z.string(),
  name: z.string(),
  lang: z.string(),
  sampleRate: z.number(),
  speakerId: z.number().optional(),
});

export const piperVoicesPayloadSchema = z.object({
  lang: z.string().optional(),
});

export const piperLanguagesPayloadSchema = z.object({});

export const piperStreamPayloadSchema = z.object({
  stream: z.instanceof(ReadableStream),
  lang: z.string().optional(),
});

export const piperStopPayloadSchema = z.object({
  reason: z.string().optional(),
  interruptedAt: z.number().optional(),
});

export const piperPausePayloadSchema = z.object({});

export const piperResumePayloadSchema = z.object({});

export const piperSuitabilityResultSchema = z.object({
  supported: z.boolean(),
  hasWasmSimd: z.boolean(),
  voiceId: z.string(),
  sampleRate: z.number(),
  speakerId: z.number().optional(),
  recommendation: z.string(),
});

export const piperPreloadedResultSchema = z.object({
  preloaded: z.boolean(),
  runtimes: z.array(z.string()).optional(),
});

export const piperSessionCreatedResultSchema = z.object({
  created: z.boolean(),
  voiceId: z.string(),
  sampleRate: z.number(),
});

export const piperWarmedResultSchema = z.object({
  warmed: z.boolean(),
  languages: z.array(z.string()),
});

export const piperReadyResultSchema = z.object({
  ready: z.boolean(),
  voiceId: z.string(),
  sampleRate: z.number(),
  speakerId: z.number().optional(),
});

export const piperVoicesResultSchema = z.object({
  voices: z.array(piperVoiceItemSchema),
});

export const piperLanguagesResultSchema = z.object({
  languages: z.array(z.string()),
});

export const piperStreamMetricsSchema = z.object({
  firstChunkToSpeechMs: z.number().optional(),
  phraseCutLatencyMs: z.number().optional(),
  firstPhraseSynthMs: z.number().optional(),
  interSegmentGapsMs: z.array(z.number()),
  averageGapMs: z.number(),
  maxGapMs: z.number(),
  interruptionLatencyMs: z.number().optional(),
  totalPhrasesSpoken: z.number(),
  totalPlaybackDurationMs: z.number(),
});

export const piperStatusResultSchema = z.object({
  status: z.enum(['speaking', 'spoken', 'stopped', 'paused', 'resumed']),
  text: z.string().optional(),
  lang: z.string().optional(),
  durationMs: z.number().optional(),
  timestamp: z.number(),
  metrics: piperStreamMetricsSchema.optional(),
});

export const piperErrorResultSchema = z.object({
  error: z.string(),
  operation: z.string().optional(),
});

export const piperBodySchema = z.object({
  status: z
    .enum(['idle', 'checking', 'preloading', 'preloaded', 'preparing', 'ready', 'speaking', 'error'])
    .default('idle'),
  isSupported: z.boolean().default(false),
  hasWasmSimd: z.boolean().default(false),
  isPreloaded: z.boolean().default(false),
  activeVoiceId: z.string().optional(),
  speakerId: z.number().optional(),
  lastSpokenText: z.string().optional(),
  lastMetrics: piperStreamMetricsSchema.optional(),
  error: z.string().optional(),
});
