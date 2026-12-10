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
  llmIntentResultSchema,
  llmPendingErrorSchema,
  llmPendingIntentSchema,
  llmPendingPublishedStatusSchema,
  llmPendingResponseSchema,
  llmPendingSessionCreatedSchema,
  llmPendingStreamedSchema,
  llmProgressResultSchema,
  llmQuotaResultSchema,
  llmResponseResultSchema,
  llmSessionCreatedResultSchema,
  llmStatusResultSchema,
  llmStreamedResultSchema,
  llmStreamPayloadSchema,
  llmStreamResultSchema,
  llmSuitabilitySchema,
  llmTokensResultSchema,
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
export type LlmStreamResult = z.infer<typeof llmStreamResultSchema>;
export type LlmStreamedResult = z.infer<typeof llmStreamedResultSchema>;
export type LlmIntentResult = z.infer<typeof llmIntentResultSchema>;
export type LlmTokensResult = z.infer<typeof llmTokensResultSchema>;
export type LlmQuotaResult = z.infer<typeof llmQuotaResultSchema>;
export type LlmErrorResult = z.infer<typeof llmErrorResultSchema>;
export type LlmPendingSessionCreated = z.infer<typeof llmPendingSessionCreatedSchema>;
export type LlmPendingResponse = z.infer<typeof llmPendingResponseSchema>;
export type LlmPendingStreamed = z.infer<typeof llmPendingStreamedSchema>;
export type LlmPendingIntent = z.infer<typeof llmPendingIntentSchema>;
export type LlmPendingError = z.infer<typeof llmPendingErrorSchema>;
export type LlmPendingPublishedStatus = z.infer<typeof llmPendingPublishedStatusSchema>;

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
  sessionCreationId?: number;
  forceRecreateSession?: boolean;
  cloneFromBaseSession?: boolean;
  resetBaseSession?: boolean;
  sessionCreated?: boolean;
  pendingStreamPrompt?: string;
  retriedLastPromptOnError?: boolean;
  pendingAppends?: string[];
  pendingAppendFlushText?: string;
  pendingAppendFlushRole?: 'system' | 'user' | 'assistant';
  pendingAppendFlushUseFreshClone?: boolean;
  pendingAppendFlushResetDraftClone?: boolean;
  appendFlushId?: number;
  pendingStreamed?: LlmPendingStreamed | null;
  downloadProgress?: number;
  downloadLoaded?: number;
  downloadTotal?: number;
  lastPrompt?: string;
  lastResponse?: string;
  pendingResponse?: LlmPendingResponse | null;
  activeStreamAccumulated?: string;
  tokenUsage?: LlmTokenUsage;
  lastError?: LlmErrorDetail;
  pendingError?: LlmPendingError | null;
  hasActiveSession?: boolean;
  isCreatingSession?: boolean;
  isolatedBridge?: boolean;
  activeInferExecutionId?: number;
  pendingInferPayload?: LlmInferPayload | null;
  pendingResolvedIntent?: LlmPendingIntent | null;
  availabilityCheckId?: number;
  activeStreamExecutionId?: number;
  cancelExecutionId?: number;
  activePromptApiStreamReader?: ReadableStreamDefaultReader<string> | null;
  responseConstraint?: Record<string, unknown>;
  omitResponseConstraintInput?: boolean;
  lastUseFreshClone?: boolean;
  lastAdoptDraftClone?: boolean;
  lastFallbackPrompt?: string;
  expectIntent?: boolean;
  firebaseConfigured?: boolean;
  firebaseReady?: boolean;
  firebaseOnline?: boolean;
  firebaseConfigureExecutionId?: number;
  firebaseInferExecutionId?: number;
  firebaseStreamExecutionId?: number;
  firebaseCancelExecutionId?: number;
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
