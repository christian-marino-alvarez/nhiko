import { z } from 'zod';
import {
  brainConfirmationRequiredSchema,
  brainConfirmationResolvedSchema,
  brainConfirmationResponseSchema,
  brainTaskAimSchema,
  brainTaskLimitsSchema,
} from '@nhiko/uca-brain/schema';
import {
  cingulateEvaluatePayloadSchema,
  cingulateSetGatePayloadSchema,
  cingulateWriteAckPayloadSchema,
} from '@nhiko/uca-cingulate/schema';
import { ALL_ASSISTANT_STATUSES } from './constants.mjs';

export const assistantStatusSchema = z.enum(
  ALL_ASSISTANT_STATUSES as [string, ...string[]],
);

export const assistantDownloadPayloadSchema = z.object({
  model: z.string().optional(),
});

export const assistantPreparePayloadSchema = z.object({
  language: z.string().optional(),
  systemInstruction: z.string().optional(),
  isExploring: z.boolean().optional(),
});

export const assistantSpeakPayloadSchema = z.object({
  text: z.string().min(1),
  voice: z.string().optional(),
  rate: z.number().positive().optional(),
});

export const assistantThinkPayloadSchema = z.object({
  prompt: z.string().min(1),
  context: z.record(z.string(), z.unknown()).optional(),
  emitFields: z.boolean().optional(),
});

export const assistantWaitPayloadSchema = z.object({
  reason: z.string().optional(),
  muted: z.boolean().optional(),
  timestamp: z.number().optional(),
});

export const assistantListenPayloadSchema = z.object({
  language: z.string().optional(),
  continuous: z.boolean().optional(),
  deviceId: z.string().optional(),
});

export const assistantStatusResultSchema = z.object({
  status: assistantStatusSchema,
  timestamp: z.number(),
});

export const assistantSpeakResultSchema = z.object({
  text: z.string(),
  status: z.enum(['speaking', 'spoken']),
});

export const assistantListenResultSchema = z.object({
  status: z.enum(['listening', 'listened']),
  language: z.string().optional(),
  transcript: z.string().optional(),
});

export const assistantConfigurePayloadSchema = z.object({
  intent: z.enum(['auto', 'fast', 'conversational', 'reasoning', 'tooling', 'private']).optional(),
  policy: z.enum(['auto', 'local-only', 'local-first', 'remote-first', 'remote-only']).optional(),
  systemInstruction: z.string().optional(),
  language: z.string().optional(),
});

export const assistantCheckSuitabilityPayloadSchema = z.object({}).optional();

export const assistantSuitabilityResultSchema = z.object({
  score: z.string(),
  isLocalFeasible: z.boolean(),
  promptApiStatus: z.string(),
  hasWebGpu: z.boolean(),
  ramGb: z.number(),
  freeStorageMb: z.number(),
  recommendation: z.string(),
  compatible: z.boolean().optional(),
  tier: z.enum(['unsupported', 'cloud_minimal', 'recommended', 'hybrid_nano']).optional(),
  missingRequired: z.array(z.string()).optional(),
  degradedFeatures: z.array(z.string()).optional(),
  chromeMajor: z.number().optional(),
  cpuCores: z.number().optional(),
  hasWasmSimd: z.boolean().optional(),
  online: z.boolean().optional(),
});

export const assistantAppendPayloadSchema = z.object({
  content: z.string().min(1),
  role: z.enum(['system', 'user', 'assistant']).optional(),
});

export const assistantProgressResultSchema = z.object({
  percentage: z.number().min(0).max(100),
  loaded: z.number().optional(),
  total: z.number().optional(),
});

export const assistantAvailableResultSchema = z.object({
  available: z.boolean(),
  status: z.string(),
  isLocalFeasible: z.boolean().optional(),
});

export const assistantStreamResultSchema = z.union([
  z.object({
    stream: z.instanceof(ReadableStream),
  }),
  z.object({
    chunk: z.string(),
    accumulated: z.string(),
    done: z.boolean(),
  }),
]);

export const assistantResponseResultSchema = z.object({
  speakText: z.string(),
  status: assistantStatusSchema,
});

export const assistantErrorSchema = z.object({
  operation: z.string(),
  message: z.string(),
});

export const assistantBodySchema = z.object({
  status: assistantStatusSchema.optional(),
});

export const cingulateEvaluateEnvelopeSchema = z.object({
  token: z.string(),
  payload: cingulateEvaluatePayloadSchema,
});

export const offscreenAssistantBodySchema = z.object({
  status: z.string(),
  ready: z.boolean().optional(),
  listenLanguage: z.string(),
  listenContinuous: z.boolean(),
  listenDeviceId: z.string().optional(),
  configuredVoiceLanguage: z.string().optional(),
  isExploring: z.boolean(),
  isPipClosed: z.boolean(),
  isMuted: z.boolean(),
  isUserSpeaking: z.boolean(),
  isVoiceSpeaking: z.boolean().default(false),
  interrupted: z.boolean(),
  hearingPrepared: z.boolean().optional(),
  hasActiveBrainTurn: z.boolean().optional(),
  speechText: z.string().optional(),
  lastVoiceError: z.string().optional(),
  speakingTimestamp: z.number().optional(),
  spokenTimestamp: z.number().optional(),
  suitability: assistantSuitabilityResultSchema.nullable().optional(),
  availableResult: assistantAvailableResultSchema.nullable().optional(),
  progressResult: assistantProgressResultSchema.nullable().optional(),
  lastError: assistantErrorSchema.nullable().optional(),
  pendingReadyPayload: z.object({ timestamp: z.number() }).nullable().optional(),
  pendingVoiceSetupPayload: z.object({ lang: z.string(), timestamp: z.number() }).nullable().optional(),
  pendingHearingPreparePayload: z.object({ timestamp: z.number() }).nullable().optional(),
  pendingHearingStartPayload: z
    .object({
      lang: z.string(),
      continuous: z.boolean(),
      deviceId: z.string().optional(),
      timestamp: z.number(),
    })
    .nullable()
    .optional(),
  pendingVoiceStopPayload: z.object({ timestamp: z.number() }).nullable().optional(),
  pendingSpeakPayload: z.object({ text: z.string(), timestamp: z.number() }).nullable().optional(),
  pendingUserStream: z
    .object({ stream: z.custom<ReadableStream<unknown>>(), token: z.string() })
    .nullable()
    .optional(),
  pendingHearingUiStream: z
    .object({ stream: z.custom<ReadableStream<unknown>>(), token: z.string() })
    .nullable()
    .optional(),
  pendingVoiceStream: z
    .object({ stream: z.custom<ReadableStream<string>>(), token: z.string() })
    .nullable()
    .optional(),
  pendingPipStream: z
    .object({ stream: z.custom<ReadableStream<string>>(), token: z.string() })
    .nullable()
    .optional(),
  pendingHearingFeedStream: z
    .object({ stream: z.custom<ReadableStream<string>>(), token: z.string() })
    .nullable()
    .optional(),
  pendingConfigurePayload: z.record(z.string(), z.unknown()).nullable().optional(),
  pendingDownloadPayload: z.record(z.string(), z.unknown()).nullable().optional(),
  pendingPreparePayload: z.record(z.string(), z.unknown()).nullable().optional(),
  pendingThinkPayload: z.record(z.string(), z.unknown()).nullable().optional(),
  pendingRequirementsPayload: z.record(z.string(), z.unknown()).nullable().optional(),
  pendingUserSpeechStartPayload: z.object({ timestamp: z.number() }).nullable().optional(),
  pendingUserSpeechEndPayload: z.object({ timestamp: z.number() }).nullable().optional(),
  pendingSpeechStartedPayload: z.object({ timestamp: z.number() }).nullable().optional(),
  pendingSpeechFinishedPayload: z.record(z.string(), z.unknown()).nullable().optional(),
  pendingSpeechStoppedPayload: z.object({ timestamp: z.number() }).nullable().optional(),
  pendingSpeechErrorPayload: z.object({ error: z.string(), timestamp: z.number() }).nullable().optional(),
  pendingPipOpenedPayload: z.record(z.string(), z.unknown()).nullable().optional(),
  pendingPipClosedPayload: z.record(z.string(), z.unknown()).nullable().optional(),
  pendingMutedPayload: z.object({ timestamp: z.number() }).nullable().optional(),
  pendingUnmutedPayload: z.object({ timestamp: z.number() }).nullable().optional(),
  pendingCancelPrefrontalPayload: z.record(z.string(), z.unknown()).nullable().optional(),
  pendingBrainTurnPayload: z.record(z.string(), z.unknown()).nullable().optional(),
  pendingBrainCancelPayload: z.record(z.string(), z.unknown()).nullable().optional(),
  pendingBrainResumePayload: z.record(z.string(), z.unknown()).nullable().optional(),
  pendingBrainCompletedPayload: z.record(z.string(), z.unknown()).nullable().optional(),
  pendingBrainFailedPayload: z.record(z.string(), z.unknown()).nullable().optional(),
  pendingBrainActionPendingPayload: z.record(z.string(), z.unknown()).nullable().optional(),
  activePendingConfirmation: brainConfirmationRequiredSchema.nullable().default(null),
  pendingPrefrontalConfirmationRequired: brainConfirmationRequiredSchema.nullable().default(null),
  pendingPrefrontalConfirmationResolved: brainConfirmationResolvedSchema.nullable().default(null),
  pendingBrainConfirmationResponse: brainConfirmationResponseSchema.nullable().default(null),
  pendingPageChangedPayload: z.record(z.string(), z.unknown()).nullable().optional(),
  pendingNavSessionPayload: z.record(z.string(), z.unknown()).nullable().optional(),
  pendingBrainCancelledPayload: z
    .object({
      pausedGoal: z.string().optional(),
      reason: z.string().optional(),
      timestamp: z.number(),
    })
    .nullable()
    .optional(),
  lastUserTurnText: z.string().optional(),
  lastAssistantSpeech: z.string().optional(),
  lastPrepareSignature: z.string().nullable().optional(),
  lastAvailableSignature: z.string().nullable().default(null),
  hasPendingUserTurnEvaluation: z.boolean().optional(),
  lastActiveHostname: z.string().optional(),
  lastActivePageUrl: z.string().optional(),
  lastActivePageTitle: z.string().optional(),
  lastPageRecallUrl: z.string().optional(),
  cognitiveWarmupStarted: z.boolean().optional(),
  activeRecalledMemoryIds: z.array(z.string()).optional(),
  activeNonTier1MemoryIds: z.array(z.string()).optional(),
  hippocampusReady: z.boolean().optional(),
  cingulateReady: z.boolean().optional(),
  cingulateGateOpen: z.boolean().default(false),
  activeCingulateWriteRequestId: z.string().nullable().default(null),
  stagedBrainTurnPayload: z.record(z.string(), z.unknown()).nullable().optional(),
  lastForwardedNavSessionKey: z.string().optional(),
  pendingHippocampusHydratePayload: z.record(z.string(), z.unknown()).nullable().optional(),
  pendingHippocampusRecallPayload: z.record(z.string(), z.unknown()).nullable().optional(),
  pendingHippocampusConsolidatePayload: z.record(z.string(), z.unknown()).nullable().optional(),
  pendingCingulateConfigurePayload: z.record(z.string(), z.unknown()).nullable().optional(),
  pendingCingulateEvaluatePayload: cingulateEvaluateEnvelopeSchema.nullable().optional(),
  pendingCingulateGatePayload: cingulateSetGatePayloadSchema.nullable().default(null),
  pendingCingulateWriteAckPayload: cingulateWriteAckPayloadSchema.nullable().default(null),
  pendingCingulateCancelPayload: z
    .object({ reason: z.string(), timestamp: z.number() })
    .nullable()
    .optional(),
  pendingPersonalitySyncPayload: z.record(z.string(), z.unknown()).nullable().optional(),
  pendingEpisodicMemorySyncPayload: z.record(z.string(), z.unknown()).nullable().optional(),
  pendingBrainMemorySyncPayload: z.record(z.string(), z.unknown()).nullable().optional(),
  pendingBrowserSuitabilityPayload: z
    .object({ includeDocumentPip: z.boolean().optional(), timestamp: z.number() })
    .nullable()
    .optional(),
  taskAim: brainTaskAimSchema.nullable().optional(),
  taskLimits: brainTaskLimitsSchema.nullable().optional(),
  latestUserRequirements: z.record(z.string(), z.unknown()).nullable().optional(),
  latestUserProfile: z.record(z.string(), z.unknown()).nullable().optional(),
  pendingOnlineSync: z
    .object({
      online: z.boolean(),
      timestamp: z.number(),
    })
    .nullable()
    .optional(),
});
