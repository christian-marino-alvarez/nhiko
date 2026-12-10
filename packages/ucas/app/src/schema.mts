import { z } from 'zod';
import {
  browserContextSchema,
  browserSuitabilityResultSchema,
} from '@nhiko/capability-browser/schema';
import type { MediaDevice } from '@nhiko/capability-media/types';
import { sidePanelViewRenderPayloadSchema } from '@nhiko/capability-side-panel/schema';
import { assistantSuitabilityResultSchema } from '@nhiko/uca-assistant/schema';
import { exploreUpdatePayloadSchema } from '@nhiko/uca-explore/schema';

export {
  getPayloadSchema as communicationChangeSchema,
  changedPayloadSchema as communicationStorageSchema,
  setPayloadSchema as communicationSetSchema,
} from '@nhiko/capability-communication/schema';

export { installSchema } from '@nhiko/capability-runtime/schema';

export const supportedLanguageSchema = z.enum(['de', 'en', 'es', 'fr', 'ja']);
export const lifecycleTriggerSchema = z.enum(['startup', 'install', 'update', 'icon']);

export const bodySchema = z.object({
  online: z.boolean().optional(),
  browser: z.any().optional(),
  language: z.string().optional(),
  step: z.string().optional(),
});

export const engineBodySchema = z.object({
  online: z.boolean().optional(),
  browser: browserContextSchema.optional(),
  language: supportedLanguageSchema.optional(),
  setupCompleted: z.boolean().optional(),
  pendingLifecycleSync: z
    .object({
      trigger: lifecycleTriggerSchema,
      timestamp: z.number(),
    })
    .nullable()
    .optional(),
  pendingOpenPage: z
    .object({
      path: z.string(),
      timestamp: z.number(),
    })
    .nullable()
    .optional(),
});

export const pageBodySchema = z.object({
  online: z.boolean().optional(),
  browser: browserContextSchema.optional(),
  language: supportedLanguageSchema.optional(),
  step: z.enum(['onboarding', 'setup', 'explore', 'ready']).optional(),
  readySyncPhase: z.enum(['pending-listen', 'listen']).nullable().optional(),
  exploreWarmupPhase: z.enum(['configuring', 'preparing', 'ready']).nullable().optional(),
  selectedDeviceId: z.string().optional(),
  devices: z.array(z.custom<MediaDevice>()).optional(),
  suitability: assistantSuitabilityResultSchema.optional(),
  pageBrowserSuitability: browserSuitabilityResultSchema.optional(),
  resolvedSuitability: assistantSuitabilityResultSchema.optional(),
  lastSetupAction: z.string().optional(),
  setupStatus: z.string().optional(),
  stepModelDone: z.boolean().optional(),
  stepMicDone: z.boolean().optional(),
  stepMicError: z.string().optional(),
  stepVoiceDone: z.boolean().optional(),
  stepVoiceError: z.string().optional(),
  isVoiceChecking: z.boolean().optional(),
  lastVoiceTranscript: z.string().optional(),
  lastVoiceMessage: z.string().optional(),
  stepExploreDone: z.boolean().optional(),
  stepExploreError: z.string().optional(),
  modelProgress: z.number().optional(),
  isDownloadingModel: z.boolean().optional(),
  isModelDownloaded: z.boolean().optional(),
  modelReady: z.boolean().optional(),
  hasIntroduced: z.boolean().optional(),
  isSpeakingInitialIntro: z.boolean().optional(),
  queuedInitialThink: z
    .object({
      action: z.string(),
      timestamp: z.number(),
    })
    .nullable()
    .optional(),
  isExploring: z.boolean().optional(),
  isPipOpen: z.boolean().optional(),
  isMuted: z.boolean().optional(),
  isSpeakingPipGreeting: z.boolean().optional(),
  isRequestingMic: z.boolean().optional(),
  isSuitabilityRequested: z.boolean().optional(),
  pendingStartupMicCheck: z.boolean().optional(),
  resumeFromMicStep: z.boolean().optional(),
  latestUserRequirements: z.record(z.string(), z.unknown()).optional(),
  pendingAssistantThink: z
    .object({
      action: z.string(),
      timestamp: z.number(),
    })
    .nullable()
    .optional(),
  pendingInitialIntroSpeech: z
    .object({
      text: z.string(),
      timestamp: z.number(),
    })
    .nullable()
    .optional(),
  pendingPipLifecycleEvent: z
    .object({
      event: z.string(),
      language: z.string(),
      muted: z.boolean().optional(),
      timestamp: z.number(),
    })
    .nullable()
    .optional(),
  pendingMuteSync: z
    .object({
      muted: z.boolean(),
      timestamp: z.number(),
    })
    .nullable()
    .optional(),
  pendingSidePanelOpen: z
    .object({
      callId: z.string(),
      timestamp: z.number(),
    })
    .nullable()
    .optional(),
  pendingMicRequest: z.object({ timestamp: z.number() }).nullable().optional(),
  pendingVoiceStop: z.object({ timestamp: z.number() }).nullable().optional(),
  pendingExploreUpdate: exploreUpdatePayloadSchema.nullable().optional(),
  pendingListeningUpdate: z
    .object({
      message: z.string(),
      timestamp: z.number(),
    })
    .nullable()
    .optional(),
  pendingConfirmationResponse: z
    .object({
      taskId: z.string(),
      confirmationId: z.string(),
      approved: z.boolean(),
      source: z.enum(['voice', 'pip']),
      timestamp: z.number(),
    })
    .nullable()
    .optional(),
});

export const sidePanelPendingStorageGetSchema = z.object({
  keys: z.array(z.string()),
  phase: z.enum(['dataset', 'details']),
  timestamp: z.number(),
});

export const sidePanelPendingViewRenderSchema = sidePanelViewRenderPayloadSchema.extend({
  timestamp: z.number(),
});

export const sidePanelPendingCallSchema = z.object({
  event: z.string(),
  value: z.record(z.string(), z.unknown()),
  timestamp: z.number(),
});

export const sidePanelAppBodySchema = z.object({
  ready: z.boolean().optional(),
  language: z.string().optional(),
  highlightedPropertyId: z.string().nullable().optional(),
  pendingRawProperties: z.array(z.record(z.string(), z.unknown())).optional(),
  pendingRequirements: z.record(z.string(), z.unknown()).nullable().optional(),
  pendingStorageGet: sidePanelPendingStorageGetSchema.nullable().optional(),
  pendingViewRender: sidePanelPendingViewRenderSchema.nullable().optional(),
  pendingSidePanelCall: sidePanelPendingCallSchema.nullable().optional(),
});

export type Body = z.infer<typeof bodySchema>;
export type EngineBody = z.infer<typeof engineBodySchema>;
export type PageBody = z.infer<typeof pageBodySchema>;
export type LifecycleTrigger = z.infer<typeof lifecycleTriggerSchema>;
export type SidePanelPendingStorageGet = z.infer<typeof sidePanelPendingStorageGetSchema>;
export type SidePanelPendingViewRender = z.infer<typeof sidePanelPendingViewRenderSchema>;
export type SidePanelPendingCall = z.infer<typeof sidePanelPendingCallSchema>;
export type SidePanelAppBody = z.infer<typeof sidePanelAppBodySchema>;