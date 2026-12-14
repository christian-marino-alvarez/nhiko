import type { z } from 'zod';
import {
  LlmDriver,
  LlmIntent,
  LlmPromptApiAvailability,
  LlmProvider,
  LlmRecommendation,
  LlmRoutingPolicy,
  LlmStatus,
  LlmSuitabilityScore,
  LlmThinkingLevel,
  type LlmDriverValue,
  type LlmIntentValue,
  type LlmPromptApiAvailabilityValue,
  type LlmProviderValue,
  type LlmRecommendationValue,
  type LlmRoutingPolicyValue,
  type LlmStatusValue,
  type LlmSuitabilityScoreValue,
  type LlmThinkingLevelValue,
} from './constants.mjs';
import type {
  llmAppendPayloadSchema,
  llmAvailablePayloadSchema,
  llmCancelPayloadSchema,
  llmClearPayloadSchema,
  llmConfigurePayloadSchema,
  llmCreateSessionPayloadSchema,
  llmDestroyPayloadSchema,
  llmDownloadPayloadSchema,
  llmErrorDetailSchema,
  llmErrorResultSchema,
  llmInferPayloadSchema,
  llmInitialMessageSchema,
  llmItemResultSchema,
  llmFieldsResultSchema,
  llmPendingAppendFlushSchema,
  llmPendingAvailabilityCheckSchema,
  llmPendingErrorSchema,
  llmPendingFieldsSchema,
  llmPendingFirebaseCancelSchema,
  llmPendingFirebaseConfigureSchema,
  llmPendingFirebaseInferSchema,
  llmPendingFirebaseStreamSchema,
  llmPendingItemSchema,
  llmPendingPromptApiCancelSchema,
  llmPendingPromptApiInferSchema,
  llmPendingPromptApiStreamSchema,
  llmPendingPublishedStatusSchema,
  llmPendingResponseSchema,
  llmPendingSessionCreatedSchema,
  llmPendingSessionCreationSchema,
  llmPendingStreamedSchema,
  llmProgressResultSchema,
  llmQuotaResultSchema,
  llmResponseResultSchema,
  llmSessionCreatedResultSchema,
  llmStatusResultSchema,
  llmStreamedResultSchema,
  llmStreamPayloadSchema,
  llmSuitabilitySchema,
  llmTokenUsageSchema,
  llmToolDefinitionSchema,
} from './schema.mjs';

export {
  LlmDriver,
  LlmIntent,
  LlmPromptApiAvailability,
  LlmProvider,
  LlmRecommendation,
  LlmRoutingPolicy,
  LlmStatus,
  LlmSuitabilityScore,
  LlmThinkingLevel,
};
export type {
  LlmDriverValue,
  LlmIntentValue,
  LlmPromptApiAvailabilityValue,
  LlmProviderValue,
  LlmRecommendationValue,
  LlmRoutingPolicyValue,
  LlmStatusValue,
  LlmSuitabilityScoreValue,
  LlmThinkingLevelValue,
};

export type LlmSuitability = z.infer<typeof llmSuitabilitySchema>;
export type LlmToolDefinition = z.infer<typeof llmToolDefinitionSchema>;
export type LlmTokenUsage = z.infer<typeof llmTokenUsageSchema>;
export type LlmErrorDetail = z.infer<typeof llmErrorDetailSchema>;
export type LlmInitialMessage = z.infer<typeof llmInitialMessageSchema>;

export type LlmConfigurePayload = z.infer<typeof llmConfigurePayloadSchema>;
export type LlmAvailablePayload = z.infer<typeof llmAvailablePayloadSchema>;
export type LlmDownloadPayload = z.infer<typeof llmDownloadPayloadSchema>;
export type LlmCreateSessionPayload = z.infer<typeof llmCreateSessionPayloadSchema>;
export type LlmInferPayload = z.infer<typeof llmInferPayloadSchema>;
export type LlmStreamPayload = z.infer<typeof llmStreamPayloadSchema>;
export type LlmAppendPayload = z.infer<typeof llmAppendPayloadSchema>;
export type LlmCancelPayload = z.infer<typeof llmCancelPayloadSchema>;
export type LlmClearPayload = z.infer<typeof llmClearPayloadSchema>;
export type LlmDestroyPayload = z.infer<typeof llmDestroyPayloadSchema>;

export type LlmStatusResult = z.infer<typeof llmStatusResultSchema>;
export type LlmProgressResult = z.infer<typeof llmProgressResultSchema>;
export type LlmSessionCreatedResult = z.infer<typeof llmSessionCreatedResultSchema>;
export type LlmResponseResult = z.infer<typeof llmResponseResultSchema>;
export type LlmStreamedResult = z.infer<typeof llmStreamedResultSchema>;
export type LlmItemResult = z.infer<typeof llmItemResultSchema>;
export type LlmFieldsResult = z.infer<typeof llmFieldsResultSchema>;
export type LlmQuotaResult = z.infer<typeof llmQuotaResultSchema>;
export type LlmErrorResult = z.infer<typeof llmErrorResultSchema>;
export type LlmPendingSessionCreated = z.infer<typeof llmPendingSessionCreatedSchema>;
export type LlmPendingResponse = z.infer<typeof llmPendingResponseSchema>;
export type LlmPendingStreamed = z.infer<typeof llmPendingStreamedSchema>;
export type LlmPendingItem = z.infer<typeof llmPendingItemSchema>;
export type LlmPendingFields = z.infer<typeof llmPendingFieldsSchema>;
export type LlmPendingError = z.infer<typeof llmPendingErrorSchema>;
export type LlmPendingPublishedStatus = z.infer<typeof llmPendingPublishedStatusSchema>;
export type LlmPendingAppendFlush = z.infer<typeof llmPendingAppendFlushSchema>;
export type LlmPendingAvailabilityCheck = z.infer<typeof llmPendingAvailabilityCheckSchema>;
export type LlmPendingPromptApiInfer = z.infer<typeof llmPendingPromptApiInferSchema>;
export type LlmPendingPromptApiStream = z.infer<typeof llmPendingPromptApiStreamSchema>;
export type LlmPendingSessionCreation = z.infer<typeof llmPendingSessionCreationSchema>;
export type LlmPendingPromptApiCancel = z.infer<typeof llmPendingPromptApiCancelSchema>;
export type LlmPendingFirebaseConfigure = z.infer<typeof llmPendingFirebaseConfigureSchema>;
export type LlmPendingFirebaseCancel = z.infer<typeof llmPendingFirebaseCancelSchema>;
export type LlmPendingFirebaseInfer = z.infer<typeof llmPendingFirebaseInferSchema>;
export type LlmPendingFirebaseStream = z.infer<typeof llmPendingFirebaseStreamSchema>;

export interface LlmBody {
  status: LlmStatusValue;
  provider: LlmProviderValue;
  driver: LlmDriverValue;
  policy: LlmRoutingPolicyValue;
  suitability?: LlmSuitability;
  resolvedDriver?: LlmDriverValue;
  resolvedProvider?: LlmProviderValue;
  model?: string;
  apiKey?: string;
  endpoint?: string;
  systemInstruction?: string;
  initialPrompts?: LlmInitialMessage[];
  seedPrompts?: LlmInitialMessage[];
  language?: string;
  temperature?: number;
  topK?: number;
  thinkingLevel?: LlmThinkingLevelValue;
  sessionRequested?: boolean;
  nextCommandSeq?: number;
  nextPromptApiStreamSeq?: number;
  nextFirebaseInferSeq?: number;
  nextFirebaseStreamSeq?: number;
  forceRecreateSession?: boolean;
  cloneFromBaseSession?: boolean;
  resetBaseSession?: boolean;
  sessionCreated?: boolean;
  pendingStreamPrompt?: string;
  retriedLastPromptOnError?: boolean;
  pendingAppends?: string[];
  pendingAppendFlush?: LlmPendingAppendFlush | null;
  pendingStreamed?: LlmPendingStreamed | null;
  downloadProgress?: number;
  downloadLoaded?: number;
  downloadTotal?: number;
  lastPrompt?: string;
  lastResponse?: string;
  pendingResponse?: LlmPendingResponse | null;
  lastError?: LlmErrorDetail;
  pendingError?: LlmPendingError | null;
  hasActiveSession?: boolean;
  isCreatingSession?: boolean;
  isolatedBridge?: boolean;
  pendingInferPayload?: LlmInferPayload | null;
  pendingAvailabilityCheck?: LlmPendingAvailabilityCheck | null;
  pendingSessionCreation?: LlmPendingSessionCreation | null;
  pendingPromptApiCancel?: LlmPendingPromptApiCancel | null;
  pendingPromptApiInfer?: LlmPendingPromptApiInfer | null;
  pendingPromptApiStream?: LlmPendingPromptApiStream | null;
  pendingStreamItem?: LlmPendingItem | null;
  pendingResolvedFields?: LlmPendingFields | null;
  activePromptApiStreamReader?: ReadableStreamDefaultReader<string> | null;
  responseConstraint?: Record<string, unknown>;
  omitResponseConstraintInput?: boolean;
  lastUseFreshClone?: boolean;
  lastAdoptDraftClone?: boolean;
  lastFallbackPrompt?: string;
  lastStreamImageDataUrl?: string;
  emitFields?: boolean;
  emitItemKeys?: string[];
  firebaseConfigured?: boolean;
  firebaseReady?: boolean;
  firebaseOnline?: boolean;
  pendingFirebaseConfigure?: LlmPendingFirebaseConfigure | null;
  pendingFirebaseCancel?: LlmPendingFirebaseCancel | null;
  pendingFirebaseInfer?: LlmPendingFirebaseInfer | null;
  pendingFirebaseStream?: LlmPendingFirebaseStream | null;
  activeTransformStreamId?: string | null;
  pendingFirebaseOperation?: 'infer' | 'stream' | null;
  lastIntent?: LlmIntentValue;
  lastInferenceSource?: 'on_device' | 'in_cloud';
  lastModel?: string;
  cloudHistory?: LlmInitialMessage[];
  lastFirebaseTurnPrompt?: string;
  pendingSessionCreated?: LlmPendingSessionCreated | null;
  lastPublishedStatusKey?: string | null;
  pendingPublishedStatus?: LlmPendingPublishedStatus | null;
}
