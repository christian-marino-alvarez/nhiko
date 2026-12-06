import type { z } from 'zod';
import type { AssistantStatusValue } from './constants.mjs';
import type {
  assistantAppendPayloadSchema,
  assistantAvailableResultSchema,
  assistantBodySchema,
  assistantCheckSuitabilityPayloadSchema,
  assistantConfigurePayloadSchema,
  assistantDownloadPayloadSchema,
  assistantErrorSchema,
  assistantListenPayloadSchema,
  assistantListenResultSchema,
  assistantPreparePayloadSchema,
  assistantProgressResultSchema,
  assistantResponseResultSchema,
  assistantSpeakPayloadSchema,
  assistantSpeakResultSchema,
  assistantStatusResultSchema,
  assistantStreamResultSchema,
  assistantSuitabilityResultSchema,
  assistantThinkPayloadSchema,
  assistantThinkResultSchema,
  assistantTypePayloadSchema,
  assistantTypeResultSchema,
  assistantWaitPayloadSchema,
  offscreenAssistantBodySchema,
} from './schema.mjs';

export type AssistantStatus = AssistantStatusValue;

export type AssistantDownloadPayload = z.infer<typeof assistantDownloadPayloadSchema>;
export type AssistantPreparePayload = z.infer<typeof assistantPreparePayloadSchema>;
export type AssistantSpeakPayload = z.infer<typeof assistantSpeakPayloadSchema>;
export type AssistantThinkPayload = z.infer<typeof assistantThinkPayloadSchema>;
export type AssistantWaitPayload = z.infer<typeof assistantWaitPayloadSchema>;
export type AssistantTypePayload = z.infer<typeof assistantTypePayloadSchema>;
export type AssistantListenPayload = z.infer<typeof assistantListenPayloadSchema>;
export type AssistantConfigurePayload = z.infer<typeof assistantConfigurePayloadSchema>;
export type AssistantCheckSuitabilityPayload = z.infer<typeof assistantCheckSuitabilityPayloadSchema>;
export type AssistantAppendPayload = z.infer<typeof assistantAppendPayloadSchema>;

export type AssistantStatusResult = z.infer<typeof assistantStatusResultSchema>;
export type AssistantSpeakResult = z.infer<typeof assistantSpeakResultSchema>;
export type AssistantThinkResult = z.infer<typeof assistantThinkResultSchema>;
export type AssistantTypeResult = z.infer<typeof assistantTypeResultSchema>;
export type AssistantListenResult = z.infer<typeof assistantListenResultSchema>;
export type AssistantErrorResult = z.infer<typeof assistantErrorSchema>;
export type AssistantProgressResult = z.infer<typeof assistantProgressResultSchema>;
export type AssistantAvailableResult = z.infer<typeof assistantAvailableResultSchema>;
export type AssistantSuitabilityResult = z.infer<typeof assistantSuitabilityResultSchema>;
export type AssistantResponseResult = z.infer<typeof assistantResponseResultSchema>;
export type AssistantStreamResult = z.infer<typeof assistantStreamResultSchema>;

export type AssistantBody = z.infer<typeof assistantBodySchema>;
export type OffscreenAssistantBody = z.infer<typeof offscreenAssistantBodySchema>;
