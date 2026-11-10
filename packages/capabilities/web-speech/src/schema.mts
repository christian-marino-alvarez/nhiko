import { z } from 'zod';

export const voiceDescriptorSchema = z.object({
  name: z.string(),
  lang: z.string(),
  default: z.boolean(),
  localService: z.boolean(),
  voiceURI: z.string(),
  score: z.number(),
  isEnhanced: z.boolean(),
});

export const webSpeechSetupPayloadSchema = z.object({
  preferredVoice: z.string().optional(),
  lang: z.string().optional(),
  rate: z.number().min(0.1).max(10).optional(),
  pitch: z.number().min(0).max(2).optional(),
  volume: z.number().min(0).max(1).optional(),
  localOnly: z.boolean().optional(),
});

export const webSpeechSetupCompletedPayloadSchema = z.object({
  selectedVoice: voiceDescriptorSchema.optional(),
  lang: z.string(),
  rate: z.number(),
  pitch: z.number(),
  volume: z.number(),
  totalVoicesAvailable: z.number(),
});

export const webSpeechSpeakPayloadSchema = z.object({
  text: z.string().min(1),
  lang: z.string().optional(),
  voice: z.string().optional(),
  rate: z.number().min(0.1).max(10).optional(),
  pitch: z.number().min(0).max(2).optional(),
  volume: z.number().min(0).max(1).optional(),
  enqueue: z.boolean().optional(),
});

export const webSpeechStreamPayloadSchema = z.object({
  stream: z.instanceof(ReadableStream),
});

export const webSpeechStartedPayloadSchema = z.object({
  text: z.string(),
  voice: z.string().optional(),
  lang: z.string(),
  timestamp: z.number(),
});

export const webSpeechSpokenPayloadSchema = z.object({
  text: z.string(),
  voice: z.string().optional(),
  lang: z.string(),
  durationMs: z.number(),
  timestamp: z.number(),
});

export const webSpeechStoppedPayloadSchema = z.object({
  timestamp: z.number(),
});

export const webSpeechPausedPayloadSchema = z.object({
  timestamp: z.number(),
});

export const webSpeechResumedPayloadSchema = z.object({
  timestamp: z.number(),
});

export const webSpeechSuitabilityPayloadSchema = z.object({
  supported: z.boolean(),
  totalVoices: z.number(),
  enhancedVoices: z.number(),
  bestVoice: voiceDescriptorSchema.optional(),
});

export const webSpeechVoicesResultPayloadSchema = z.object({
  voices: z.array(voiceDescriptorSchema),
  selectedVoice: voiceDescriptorSchema.optional(),
});

export const webSpeechErrorPayloadSchema = z.object({
  error: z.string(),
  code: z.string().optional(),
  text: z.string().optional(),
});

export const webSpeechBodySchema = z.object({
  configured: z.boolean(),
  selectedVoice: voiceDescriptorSchema.optional(),
  lang: z.string(),
  rate: z.number(),
  pitch: z.number(),
  volume: z.number(),
  speaking: z.boolean(),
  paused: z.boolean(),
  queueLength: z.number(),
});

