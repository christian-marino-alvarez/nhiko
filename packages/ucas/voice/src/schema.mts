import { z } from 'zod';
import { VoiceDriver } from './constants.mts';

export const voiceDriverSchema = z.nativeEnum(VoiceDriver);

export const voiceSetupPayloadSchema = z.object({
  driver: voiceDriverSchema.optional(),
  preferredVoice: z.string().optional(),
  lang: z.string().optional(),
  rate: z.number().min(0.1).max(10).optional(),
  pitch: z.number().min(0).max(2).optional(),
  volume: z.number().min(0).max(1).optional(),
});

export const voiceSetupCompletedPayloadSchema = z.object({
  driver: voiceDriverSchema,
  selectedVoice: z.any().optional(),
  lang: z.string(),
  rate: z.number(),
  pitch: z.number(),
  volume: z.number(),
  totalVoicesAvailable: z.number(),
});

export const voiceStreamPayloadSchema = z.object({
  stream: z.instanceof(ReadableStream),
});

export const voiceSpeakPayloadSchema = z.object({
  text: z.string().min(1),
  lang: z.string().optional(),
  voice: z.string().optional(),
  rate: z.number().min(0.1).max(10).optional(),
  pitch: z.number().min(0).max(2).optional(),
  volume: z.number().min(0).max(1).optional(),
  enqueue: z.boolean().optional(),
});

export const voiceSpokenPayloadSchema = z.object({
  text: z.string(),
  voice: z.string().optional(),
  lang: z.string(),
  durationMs: z.number(),
  timestamp: z.number(),
});

export const voiceStoppedPayloadSchema = z.object({
  timestamp: z.number(),
});

export const voicePausedPayloadSchema = z.object({
  timestamp: z.number(),
});

export const voiceResumedPayloadSchema = z.object({
  timestamp: z.number(),
});

export const voiceSuitabilityPayloadSchema = z.object({
  supported: z.boolean(),
  driver: voiceDriverSchema,
  totalVoices: z.number(),
  enhancedVoices: z.number(),
  bestVoice: z.any().optional(),
});

export const voiceErrorPayloadSchema = z.object({
  error: z.string(),
  code: z.string().optional(),
  text: z.string().optional(),
});

export const voiceBodySchema = z.object({
  driver: voiceDriverSchema,
  configured: z.boolean(),
  selectedVoice: z.any().optional(),
  lang: z.string(),
  rate: z.number(),
  pitch: z.number(),
  volume: z.number(),
  speaking: z.boolean(),
  paused: z.boolean(),
  speakingEventId: z.number().optional(),
  lastSpoken: voiceSpokenPayloadSchema.optional(),
  lastStopped: voiceStoppedPayloadSchema.optional(),
  lastDriverError: voiceErrorPayloadSchema.extend({ timestamp: z.number() }).optional(),
});

