import { z } from 'zod';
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
});

export const assistantWaitPayloadSchema = z.object({
  reason: z.string().optional(),
  muted: z.boolean().optional(),
  timestamp: z.number().optional(),
});

export const assistantTypePayloadSchema = z.object({
  text: z.string(),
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

export const assistantThinkResultSchema = z.object({
  prompt: z.string(),
  result: z.string().optional(),
  status: z.enum(['thinking', 'thought']),
});

export const assistantTypeResultSchema = z.object({
  text: z.string(),
  status: z.enum(['typing', 'typed']),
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
  interrupted: z.boolean(),
  hearingPrepared: z.boolean().optional(),
  hasActiveBrainTurn: z.boolean().optional(),
  speechText: z.string().optional(),
  lastVoiceError: z.string().optional(),
  speakingTimestamp: z.number().optional(),
  spokenTimestamp: z.number().optional(),
  suitability: assistantSuitabilityResultSchema.optional(),
  availableResult: assistantAvailableResultSchema.optional(),
  progressResult: assistantProgressResultSchema.optional(),
  lastError: assistantErrorSchema.optional(),
  pendingReadyPayload: z.object({ timestamp: z.number() }).optional(),
  pendingVoiceSetupPayload: z.object({ lang: z.string(), timestamp: z.number() }).optional(),
  pendingHearingPreparePayload: z.object({ timestamp: z.number() }).nullable().optional(),
  pendingHearingStartPayload: z
    .object({
      lang: z.string(),
      continuous: z.boolean(),
      deviceId: z.string().optional(),
      timestamp: z.number(),
    })
    .optional(),
  pendingVoiceStopPayload: z.object({ timestamp: z.number() }).optional(),
  pendingSpeakPayload: z.object({ text: z.string(), timestamp: z.number() }).optional(),
  pendingUserStream: z
    .object({ stream: z.custom<ReadableStream<unknown>>(), token: z.string() })
    .optional(),
  pendingHearingUiStream: z
    .object({ stream: z.custom<ReadableStream<unknown>>(), token: z.string() })
    .optional(),
  pendingVoiceStream: z
    .object({ stream: z.custom<ReadableStream<string>>(), token: z.string() })
    .optional(),
  pendingPipStream: z
    .object({ stream: z.custom<ReadableStream<string>>(), token: z.string() })
    .optional(),
  pendingHearingFeedStream: z
    .object({ stream: z.custom<ReadableStream<string>>(), token: z.string() })
    .optional(),
  pendingConfigurePayload: z.record(z.string(), z.unknown()).optional(),
  pendingDownloadPayload: z.record(z.string(), z.unknown()).optional(),
  pendingPreparePayload: z.record(z.string(), z.unknown()).optional(),
  pendingThinkPayload: z.record(z.string(), z.unknown()).optional(),
  pendingRequirementsPayload: z.record(z.string(), z.unknown()).optional(),
  pendingUserSpeechStartPayload: z.object({ timestamp: z.number() }).optional(),
  pendingUserSpeechEndPayload: z.object({ timestamp: z.number() }).optional(),
  pendingSpeechStartedPayload: z.object({ timestamp: z.number() }).optional(),
  pendingSpeechFinishedPayload: z.record(z.string(), z.unknown()).optional(),
  pendingSpeechStoppedPayload: z.object({ timestamp: z.number() }).optional(),
  pendingSpeechErrorPayload: z.object({ error: z.string(), timestamp: z.number() }).optional(),
  pendingPipOpenedPayload: z.record(z.string(), z.unknown()).optional(),
  pendingPipClosedPayload: z.record(z.string(), z.unknown()).optional(),
  pendingMutedPayload: z.object({ timestamp: z.number() }).optional(),
  pendingUnmutedPayload: z.object({ timestamp: z.number() }).optional(),
  pendingCancelPrefrontalPayload: z.record(z.string(), z.unknown()).optional(),
  pendingBrainTurnPayload: z.record(z.string(), z.unknown()).optional(),
  pendingBrainCancelPayload: z.record(z.string(), z.unknown()).optional(),
  pendingBrainSetSyncPayload: z.record(z.string(), z.unknown()).optional(),
  pendingPipCompactPrompt: z
    .object({
      mode: z.enum(['compact', 'expand']),
      reason: z.enum(['voice', 'navigation']),
      timestamp: z.number(),
    })
    .nullable()
    .optional(),
  pendingBrainCompletedPayload: z.record(z.string(), z.unknown()).optional(),
  pendingBrainFailedPayload: z.record(z.string(), z.unknown()).optional(),
  pendingPageChangedPayload: z.record(z.string(), z.unknown()).optional(),
  pendingNavSessionPayload: z.record(z.string(), z.unknown()).optional(),
  pendingNavSyncPayload: z.record(z.string(), z.unknown()).optional(),
  pendingBrainCancelledPayload: z
    .object({
      pausedGoal: z.string().optional(),
      reason: z.string().optional(),
      timestamp: z.number(),
    })
    .optional(),
  lastUserTurnText: z.string().optional(),
  lastPrepareSignature: z.string().nullable().optional(),
  hasPendingUserTurnEvaluation: z.boolean().optional(),
  lastActiveHostname: z.string().optional(),
  activeRecalledMemoryIds: z.array(z.string()).optional(),
  hippocampusReady: z.boolean().optional(),
  stagedBrainTurnPayload: z.record(z.string(), z.unknown()).nullable().optional(),
  lastForwardedNavSessionKey: z.string().optional(),
  pendingHippocampusHydratePayload: z.record(z.string(), z.unknown()).optional(),
  pendingHippocampusRecallPayload: z.record(z.string(), z.unknown()).optional(),
  pendingHippocampusConsolidatePayload: z.record(z.string(), z.unknown()).nullable().optional(),
  pendingCingulateConfigurePayload: z.record(z.string(), z.unknown()).optional(),
  pendingCingulateEvaluatePayload: z.record(z.string(), z.unknown()).nullable().optional(),
  pendingPersonalitySyncPayload: z.record(z.string(), z.unknown()).optional(),
  pendingBrainMemorySyncPayload: z.record(z.string(), z.unknown()).optional(),
  pendingBrowserSuitabilityPayload: z
    .object({ includeDocumentPip: z.boolean().optional(), timestamp: z.number() })
    .optional(),
});
