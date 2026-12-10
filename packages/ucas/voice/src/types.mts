import type { z } from 'zod';
import type {
  voiceBodySchema,
  voiceErrorPayloadSchema,
  voicePausedPayloadSchema,
  voiceResumedPayloadSchema,
  voiceSetupCompletedPayloadSchema,
  voiceSetupPayloadSchema,
  voiceSpeakPayloadSchema,
  voiceSpeakingPayloadSchema,
  voiceSpokenPayloadSchema,
  voiceStoppedPayloadSchema,
  voiceStreamPayloadSchema,
  voiceSuitabilityPayloadSchema,
} from './schema.mts';

export type VoiceSetupPayload = z.infer<typeof voiceSetupPayloadSchema>;
export type VoiceSetupCompletedPayload = z.infer<typeof voiceSetupCompletedPayloadSchema>;
export type VoiceStreamPayload = z.infer<typeof voiceStreamPayloadSchema>;
export type VoiceSpeakPayload = z.infer<typeof voiceSpeakPayloadSchema>;
export type VoiceSpeakingPayload = z.infer<typeof voiceSpeakingPayloadSchema>;
export type VoiceSpokenPayload = z.infer<typeof voiceSpokenPayloadSchema>;
export type VoiceStoppedPayload = z.infer<typeof voiceStoppedPayloadSchema>;
export type VoicePausedPayload = z.infer<typeof voicePausedPayloadSchema>;
export type VoiceResumedPayload = z.infer<typeof voiceResumedPayloadSchema>;
export type VoiceSuitabilityPayload = z.infer<typeof voiceSuitabilityPayloadSchema>;
export type VoiceErrorPayload = z.infer<typeof voiceErrorPayloadSchema>;
export type VoiceBody = z.infer<typeof voiceBodySchema>;
