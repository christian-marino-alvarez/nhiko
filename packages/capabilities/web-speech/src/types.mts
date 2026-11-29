import type { z } from 'zod';
import type {
  voiceDescriptorSchema,
  webSpeechBodySchema,
  webSpeechConfigSchema,
  webSpeechErrorPayloadSchema,
  webSpeechPausedPayloadSchema,
  webSpeechResumedPayloadSchema,
  webSpeechSetupCompletedPayloadSchema,
  webSpeechSetupPayloadSchema,
  webSpeechSpeakPayloadSchema,
  webSpeechSpokenPayloadSchema,
  webSpeechStartedPayloadSchema,
  webSpeechStoppedPayloadSchema,
  webSpeechStreamPayloadSchema,
  webSpeechSuitabilityPayloadSchema,
  webSpeechVoicesResultPayloadSchema,
} from './schema.mts';

export type VoiceDescriptor = z.infer<typeof voiceDescriptorSchema>;
export type WebSpeechConfig = z.infer<typeof webSpeechConfigSchema>;
export type WebSpeechSetupPayload = z.infer<typeof webSpeechSetupPayloadSchema>;
export type WebSpeechSetupCompletedPayload = z.infer<typeof webSpeechSetupCompletedPayloadSchema>;
export type WebSpeechSpeakPayload = z.infer<typeof webSpeechSpeakPayloadSchema>;
export type WebSpeechStreamPayload = z.infer<typeof webSpeechStreamPayloadSchema>;
export type WebSpeechStartedPayload = z.infer<typeof webSpeechStartedPayloadSchema>;
export type WebSpeechSpokenPayload = z.infer<typeof webSpeechSpokenPayloadSchema>;
export type WebSpeechStoppedPayload = z.infer<typeof webSpeechStoppedPayloadSchema>;
export type WebSpeechPausedPayload = z.infer<typeof webSpeechPausedPayloadSchema>;
export type WebSpeechResumedPayload = z.infer<typeof webSpeechResumedPayloadSchema>;
export type WebSpeechSuitabilityPayload = z.infer<typeof webSpeechSuitabilityPayloadSchema>;
export type WebSpeechVoicesResultPayload = z.infer<typeof webSpeechVoicesResultPayloadSchema>;
export type WebSpeechErrorPayload = z.infer<typeof webSpeechErrorPayloadSchema>;
export type WebSpeechBody = z.infer<typeof webSpeechBodySchema>;
