import { z } from 'zod';

export const sileroVadCheckSuitabilityPayloadSchema = z.object({}).optional();

export const sileroVadPreparePayloadSchema = z.object({}).optional();

export const sileroVadStartPayloadSchema = z
  .object({
    ttsActive: z.boolean().optional(),
    deviceId: z.string().optional(),
  })
  .optional();

export const sileroVadStopPayloadSchema = z.object({}).optional();

export const sileroVadSetModePayloadSchema = z.object({
  ttsActive: z.boolean(),
});

export const sileroVadSuitabilityResultSchema = z.object({
  supported: z.boolean(),
  hasAudioWorklet: z.boolean(),
  hasGetUserMedia: z.boolean(),
  hasWorker: z.boolean(),
  recommendation: z.string(),
});

export const sileroVadReadyResultSchema = z.object({
  ready: z.boolean(),
  sampleRate: z.number(),
});

export const sileroVadStartedResultSchema = z.object({
  started: z.boolean(),
  hardwareSampleRate: z.number(),
  targetSampleRate: z.number(),
});

export const sileroVadStoppedResultSchema = z.object({
  stopped: z.boolean(),
  timestamp: z.number(),
});

export const sileroVadModeChangedResultSchema = z.object({
  ttsActive: z.boolean(),
  timestamp: z.number(),
});

export const sileroVadSpeechEventResultSchema = z.object({
  probability: z.number().optional(),
  rms: z.number().optional(),
  timestamp: z.number(),
});

export const sileroVadErrorResultSchema = z.object({
  error: z.string(),
  operation: z.string().optional(),
});

export const sileroVadBodySchema = z.object({
  status: z.enum(['idle', 'ready', 'listening', 'stopped', 'error']).optional(),
  isSupported: z.boolean().optional(),
  ttsActive: z.boolean().optional(),
  lastError: z.string().optional(),
});

