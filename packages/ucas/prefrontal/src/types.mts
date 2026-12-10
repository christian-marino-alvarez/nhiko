import type { z } from 'zod';
import type {
  conversationSessionSchema,
  pendingBrainReactionItemSchema,
  prefrontalAimUpdatedResultSchema,
  prefrontalAppendPayloadSchema,
  prefrontalBodySchema,
  prefrontalCancelPayloadSchema,
  prefrontalCheckSuitabilityPayloadSchema,
  prefrontalConfigurePayloadSchema,
  prefrontalConfirmationDecisionSchema,
  prefrontalConfirmationRequiredSchema,
  prefrontalConfirmationResolvedSchema,
  prefrontalCreateSessionCommandSchema,
  prefrontalDownloadPayloadSchema,
  prefrontalErrorResultSchema,
  prefrontalInitialPromptMessageSchema,
  prefrontalLifecyclePayloadSchema,
  prefrontalPersonalityProfileSchema,
  prefrontalPersonalitySyncedPayloadSchema,
  prefrontalPipModeResultSchema,
  prefrontalPreparePayloadSchema,
  prefrontalRequirementsSyncedPayloadSchema,
  prefrontalSignalCommandSchema,
  prefrontalSpeakResultSchema,
  prefrontalSpeechEventPayloadSchema,
  prefrontalSpeechStreamResultSchema,
  prefrontalStatusChangedResultSchema,
  prefrontalStatusSchema,
  prefrontalTaskAimSchema,
  prefrontalThinkPayloadSchema,
  prefrontalUserSpeechEventSchema,
  prefrontalUserStreamPayloadSchema,
} from './schema.mjs';

export type PrefrontalStatus = z.infer<typeof prefrontalStatusSchema>;
export type PrefrontalInitialPromptMessage = z.infer<typeof prefrontalInitialPromptMessageSchema>;
export type ConversationSession = z.infer<typeof conversationSessionSchema>;
export type PendingBrainReactionItem = z.infer<typeof pendingBrainReactionItemSchema>;
export type PrefrontalConfigurePayload = z.infer<typeof prefrontalConfigurePayloadSchema>;
export type PrefrontalCheckSuitabilityPayload = z.infer<
  typeof prefrontalCheckSuitabilityPayloadSchema
>;
export type PrefrontalDownloadPayload = z.infer<typeof prefrontalDownloadPayloadSchema>;
export type PrefrontalPreparePayload = z.infer<typeof prefrontalPreparePayloadSchema>;
export type PrefrontalThinkPayload = z.infer<typeof prefrontalThinkPayloadSchema>;
export type PrefrontalAppendPayload = z.infer<typeof prefrontalAppendPayloadSchema>;
export type PrefrontalUserStreamPayload = z.infer<typeof prefrontalUserStreamPayloadSchema>;
export type PrefrontalUserSpeechEvent = z.infer<typeof prefrontalUserSpeechEventSchema>;
export type PrefrontalSpeechEventPayload = z.infer<typeof prefrontalSpeechEventPayloadSchema>;
export type PrefrontalRequirementsSyncedPayload = z.infer<
  typeof prefrontalRequirementsSyncedPayloadSchema
>;
export type PrefrontalPersonalityProfile = z.infer<typeof prefrontalPersonalityProfileSchema>;
export type PrefrontalPersonalitySyncedPayload = z.infer<
  typeof prefrontalPersonalitySyncedPayloadSchema
>;
export type PrefrontalLifecyclePayload = z.infer<typeof prefrontalLifecyclePayloadSchema>;
export type PrefrontalCancelPayload = z.infer<typeof prefrontalCancelPayloadSchema>;
export type PrefrontalStatusChangedResult = z.infer<typeof prefrontalStatusChangedResultSchema>;
export type PrefrontalSpeechStreamResult = z.infer<typeof prefrontalSpeechStreamResultSchema>;
export type PrefrontalSpeakResult = z.infer<typeof prefrontalSpeakResultSchema>;
export type PrefrontalErrorResult = z.infer<typeof prefrontalErrorResultSchema>;
export type PrefrontalTaskAim = z.infer<typeof prefrontalTaskAimSchema>;
export type PrefrontalAimUpdatedResult = z.infer<typeof prefrontalAimUpdatedResultSchema>;
export type PrefrontalPipModeResult = z.infer<typeof prefrontalPipModeResultSchema>;
export type PrefrontalConfirmationRequired = z.infer<typeof prefrontalConfirmationRequiredSchema>;
export type PrefrontalConfirmationResolved = z.infer<typeof prefrontalConfirmationResolvedSchema>;
export type PrefrontalConfirmationDecision = z.infer<typeof prefrontalConfirmationDecisionSchema>;
export type PrefrontalSignalCommand = z.infer<typeof prefrontalSignalCommandSchema>;
export type PrefrontalCreateSessionCommand = z.infer<typeof prefrontalCreateSessionCommandSchema>;
export type PrefrontalBody = z.infer<typeof prefrontalBodySchema>;
