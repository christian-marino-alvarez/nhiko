import type { z } from 'zod';
import type {
  conversationSessionSchema,
  pendingBrainReactionItemSchema,
  thalamusAimUpdatedResultSchema,
  thalamusAppendPayloadSchema,
  thalamusBodySchema,
  thalamusCancelPayloadSchema,
  thalamusCheckSuitabilityPayloadSchema,
  thalamusConfigurePayloadSchema,
  thalamusConfirmationDecisionSchema,
  thalamusConfirmationRequiredSchema,
  thalamusConfirmationResolvedSchema,
  thalamusCreateSessionCommandSchema,
  thalamusDownloadPayloadSchema,
  thalamusErrorResultSchema,
  thalamusInitialPromptMessageSchema,
  thalamusLifecyclePayloadSchema,
  thalamusPersonalityProfileSchema,
  thalamusPersonalitySyncedPayloadSchema,
  thalamusPipModeResultSchema,
  thalamusPreparePayloadSchema,
  thalamusRequirementsSyncedPayloadSchema,
  thalamusSignalCommandSchema,
  thalamusSpeakResultSchema,
  thalamusSpeechEventPayloadSchema,
  thalamusSpeechStreamResultSchema,
  thalamusStatusChangedResultSchema,
  thalamusStatusSchema,
  thalamusTaskAimSchema,
  thalamusThinkPayloadSchema,
  thalamusUserSpeechEventSchema,
  thalamusUserStreamPayloadSchema,
} from './schema.mjs';

export type ThalamusStatus = z.infer<typeof thalamusStatusSchema>;
export type ThalamusInitialPromptMessage = z.infer<typeof thalamusInitialPromptMessageSchema>;
export type ConversationSession = z.infer<typeof conversationSessionSchema>;
export type PendingBrainReactionItem = z.infer<typeof pendingBrainReactionItemSchema>;
export type ThalamusConfigurePayload = z.infer<typeof thalamusConfigurePayloadSchema>;
export type ThalamusCheckSuitabilityPayload = z.infer<
  typeof thalamusCheckSuitabilityPayloadSchema
>;
export type ThalamusDownloadPayload = z.infer<typeof thalamusDownloadPayloadSchema>;
export type ThalamusPreparePayload = z.infer<typeof thalamusPreparePayloadSchema>;
export type ThalamusThinkPayload = z.infer<typeof thalamusThinkPayloadSchema>;
export type ThalamusAppendPayload = z.infer<typeof thalamusAppendPayloadSchema>;
export type ThalamusUserStreamPayload = z.infer<typeof thalamusUserStreamPayloadSchema>;
export type ThalamusUserSpeechEvent = z.infer<typeof thalamusUserSpeechEventSchema>;
export type ThalamusSpeechEventPayload = z.infer<typeof thalamusSpeechEventPayloadSchema>;
export type ThalamusRequirementsSyncedPayload = z.infer<
  typeof thalamusRequirementsSyncedPayloadSchema
>;
export type ThalamusPersonalityProfile = z.infer<typeof thalamusPersonalityProfileSchema>;
export type ThalamusPersonalitySyncedPayload = z.infer<
  typeof thalamusPersonalitySyncedPayloadSchema
>;
export type ThalamusLifecyclePayload = z.infer<typeof thalamusLifecyclePayloadSchema>;
export type ThalamusCancelPayload = z.infer<typeof thalamusCancelPayloadSchema>;
export type ThalamusStatusChangedResult = z.infer<typeof thalamusStatusChangedResultSchema>;
export type ThalamusSpeechStreamResult = z.infer<typeof thalamusSpeechStreamResultSchema>;
export type ThalamusSpeakResult = z.infer<typeof thalamusSpeakResultSchema>;
export type ThalamusErrorResult = z.infer<typeof thalamusErrorResultSchema>;
export type ThalamusTaskAim = z.infer<typeof thalamusTaskAimSchema>;
export type ThalamusAimUpdatedResult = z.infer<typeof thalamusAimUpdatedResultSchema>;
export type ThalamusPipModeResult = z.infer<typeof thalamusPipModeResultSchema>;
export type ThalamusConfirmationRequired = z.infer<typeof thalamusConfirmationRequiredSchema>;
export type ThalamusConfirmationResolved = z.infer<typeof thalamusConfirmationResolvedSchema>;
export type ThalamusConfirmationDecision = z.infer<typeof thalamusConfirmationDecisionSchema>;
export type ThalamusSignalCommand = z.infer<typeof thalamusSignalCommandSchema>;
export type ThalamusCreateSessionCommand = z.infer<typeof thalamusCreateSessionCommandSchema>;
export type ThalamusBody = z.infer<typeof thalamusBodySchema>;
