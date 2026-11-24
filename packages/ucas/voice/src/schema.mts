import { z } from 'zod';
import { VoiceDriver } from './constants.mts';

export const voiceDriverSchema = z.nativeEnum(VoiceDriver);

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

export const voiceErrorPayloadSchema = z.object({
  error: z.string(),
  code: z.string().optional(),
  text: z.string().optional(),
});

