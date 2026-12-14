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
  lastWorkspaceOpenTimestamp: z.number().optional(),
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
  pendingBookmarksSync: z
    .object({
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
  isVoiceChecking: z.boolean().optional(),
  lastVoiceTranscript: z.string().optional(),
  lastVoiceMessage: z.string().optional(),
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
  pendingWorkspaceOpen: z
    .object({
      tab: z.string(),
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
      rememberForSite: z.boolean().optional(),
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

export const workspacePendingTimestampSchema = z.object({
  timestamp: z.number(),
});

export const workspacePendingStorageGetSchema = z.object({
  all: z.boolean().optional(),
  area: z.enum(['local', 'session']).optional(),
  keys: z.array(z.string()).optional(),
  timestamp: z.number(),
});

export const workspacePendingSessionStorageGetSchema = z.object({
  all: z.literal(true),
  area: z.literal('session'),
  timestamp: z.number(),
});

export const workspacePendingStorageSetSchema = z.object({
  entries: z.record(z.string(), z.unknown()),
  timestamp: z.number(),
});

export const workspacePendingStorageRemoveSchema = z.object({
  keys: z.array(z.string()),
  timestamp: z.number(),
});

export const workspacePendingBookmarksListSchema = z.object({
  language: z.string().optional(),
  timestamp: z.number(),
});

export const workspacePendingBookmarksSyncSchema = z.object({
  properties: z.array(z.record(z.string(), z.unknown())).optional(),
  language: z.string().optional(),
  pruneOrphans: z.boolean().optional(),
  timestamp: z.number(),
});

export const workspacePendingBookmarksRemoveSchema = z.object({
  propertyId: z.string().optional(),
  url: z.string().optional(),
  bookmarkId: z.string().optional(),
  language: z.string().optional(),
  timestamp: z.number(),
});

export const workspacePendingIndexedDbCommandSchema = z.discriminatedUnion('signal', [
  z.object({
    signal: z.literal('indexed-db.inspect'),
    payload: z.object({
      dbName: z.string(),
      storeNames: z.array(z.string()).optional(),
    }),
    timestamp: z.number(),
  }),
  z.object({
    signal: z.literal('indexed-db.delete'),
    payload: z.object({
      dbName: z.string(),
    }),
    timestamp: z.number(),
  }),
]);

export const workspacePendingCacheCommandSchema = z.discriminatedUnion('signal', [
  z.object({
    signal: z.literal('cache.inspect'),
    payload: z.object({
      cacheName: z.string(),
    }),
    timestamp: z.number(),
  }),
  z.object({
    signal: z.literal('cache.delete'),
    payload: z.object({
      cacheName: z.string(),
    }),
    timestamp: z.number(),
  }),
]);

export const workspacePendingBrowserReadHashSchema = z.object({
  reason: z.string().optional(),
  timestamp: z.number(),
});

export const workspacePendingBrowserReplaceHashSchema = z.object({
  hash: z.string(),
  timestamp: z.number(),
});

export const workspacePendingBrowserCopyTextSchema = z.object({
  text: z.string(),
  requestId: z.string().optional(),
  timestamp: z.number(),
});

export const workspacePendingBrowserDownloadFileSchema = z.object({
  filename: z.string(),
  content: z.string(),
  mimeType: z.string().optional(),
  requestId: z.string().optional(),
  timestamp: z.number(),
});

export const workspacePendingLogsDownloadRequestSchema = z.object({
  filename: z.string(),
  toastMessage: z.string().nullable().optional(),
  timestamp: z.number(),
});

export const workspacePendingToastShowSchema = z.object({
  message: z.string(),
  timestamp: z.number(),
});

export const workspacePendingHashChangedSchema = z.object({
  tab: z.string().optional(),
  propertyId: z.string().optional(),
  timestamp: z.number(),
});

export const workspaceBookmarksStateSchema = z.object({
  granted: z.boolean(),
  folderId: z.string().nullable(),
  items: z.array(z.record(z.string(), z.unknown())),
  lastSyncedAt: z.number().nullable(),
});

export const workspaceEnginesStatusSchema = z.object({
  indexedDbExists: z.boolean(),
  pagesCount: z.number(),
  memoriesCount: z.number(),
  cacheModelsCount: z.number(),
  cacheModelNames: z.array(z.string()),
  sessionKeysCount: z.number(),
  sessionBytes: z.number(),
  logsCount: z.number(),
  inspectedAt: z.number(),
});

export const workspacePendingViewRenderSchema = z.object({
  storageEntries: z.record(z.string(), z.unknown()),
  bookmarksState: workspaceBookmarksStateSchema.optional(),
  enginesStatus: workspaceEnginesStatusSchema.optional(),
  initialTab: z.string().optional(),
  initialPropertyId: z.string().nullable().optional(),
  language: z.string().optional(),
  timestamp: z.number(),
});

export const workspaceAppBodySchema = z.object({
  ready: z.boolean().optional(),
  language: z.string().optional(),
  storageEntries: z.record(z.string(), z.unknown()).optional(),
  bookmarksState: workspaceBookmarksStateSchema.optional(),
  enginesStatus: workspaceEnginesStatusSchema.optional(),
  initialTab: z.string().optional(),
  initialPropertyId: z.string().nullable().optional(),
  pendingCopyToastMessage: z.string().nullable().optional(),
  pendingDownloadToastMessage: z.string().nullable().optional(),
  pendingLogsDownloadRequest: workspacePendingLogsDownloadRequestSchema.nullable().optional(),
  pendingStorageGet: workspacePendingStorageGetSchema.nullable().optional(),
  pendingSessionStorageGet: workspacePendingSessionStorageGetSchema.nullable().optional(),
  pendingStorageSet: workspacePendingStorageSetSchema.nullable().optional(),
  pendingStorageRemove: workspacePendingStorageRemoveSchema.nullable().optional(),
  pendingStorageClear: workspacePendingTimestampSchema.nullable().optional(),
  pendingBookmarksCheck: workspacePendingTimestampSchema.nullable().optional(),
  pendingBookmarksRequest: workspacePendingTimestampSchema.nullable().optional(),
  pendingBookmarksList: workspacePendingBookmarksListSchema.nullable().optional(),
  pendingBookmarksSync: workspacePendingBookmarksSyncSchema.nullable().optional(),
  pendingBookmarksRemove: workspacePendingBookmarksRemoveSchema.nullable().optional(),
  pendingIndexedDbCommand: workspacePendingIndexedDbCommandSchema.nullable().optional(),
  pendingCacheCommand: workspacePendingCacheCommandSchema.nullable().optional(),
  pendingBrowserReadHash: workspacePendingBrowserReadHashSchema.nullable().optional(),
  pendingBrowserReplaceHash: workspacePendingBrowserReplaceHashSchema.nullable().optional(),
  pendingBrowserCopyText: workspacePendingBrowserCopyTextSchema.nullable().optional(),
  pendingBrowserDownloadFile: workspacePendingBrowserDownloadFileSchema.nullable().optional(),
  pendingToastShow: workspacePendingToastShowSchema.nullable().optional(),
  pendingHashChanged: workspacePendingHashChangedSchema.nullable().optional(),
  pendingViewRender: workspacePendingViewRenderSchema.nullable().optional(),
});

export type Body = z.infer<typeof bodySchema>;
export type EngineBody = z.infer<typeof engineBodySchema>;
export type PageBody = z.infer<typeof pageBodySchema>;
export type LifecycleTrigger = z.infer<typeof lifecycleTriggerSchema>;
export type SidePanelPendingStorageGet = z.infer<typeof sidePanelPendingStorageGetSchema>;
export type SidePanelPendingViewRender = z.infer<typeof sidePanelPendingViewRenderSchema>;
export type SidePanelPendingCall = z.infer<typeof sidePanelPendingCallSchema>;
export type SidePanelAppBody = z.infer<typeof sidePanelAppBodySchema>;
export type WorkspacePendingTimestamp = z.infer<typeof workspacePendingTimestampSchema>;
export type WorkspacePendingStorageGet = z.infer<typeof workspacePendingStorageGetSchema>;
export type WorkspacePendingSessionStorageGet = z.infer<
  typeof workspacePendingSessionStorageGetSchema
>;
export type WorkspacePendingStorageSet = z.infer<typeof workspacePendingStorageSetSchema>;
export type WorkspacePendingStorageRemove = z.infer<typeof workspacePendingStorageRemoveSchema>;
export type WorkspacePendingBookmarksList = z.infer<typeof workspacePendingBookmarksListSchema>;
export type WorkspacePendingBookmarksSync = z.infer<typeof workspacePendingBookmarksSyncSchema>;
export type WorkspacePendingBookmarksRemove = z.infer<typeof workspacePendingBookmarksRemoveSchema>;
export type WorkspacePendingIndexedDbCommand = z.infer<
  typeof workspacePendingIndexedDbCommandSchema
>;
export type WorkspacePendingCacheCommand = z.infer<typeof workspacePendingCacheCommandSchema>;
export type WorkspacePendingBrowserReadHash = z.infer<
  typeof workspacePendingBrowserReadHashSchema
>;
export type WorkspacePendingBrowserReplaceHash = z.infer<
  typeof workspacePendingBrowserReplaceHashSchema
>;
export type WorkspacePendingBrowserCopyText = z.infer<
  typeof workspacePendingBrowserCopyTextSchema
>;
export type WorkspacePendingBrowserDownloadFile = z.infer<
  typeof workspacePendingBrowserDownloadFileSchema
>;
export type WorkspacePendingLogsDownloadRequest = z.infer<
  typeof workspacePendingLogsDownloadRequestSchema
>;
export type WorkspacePendingToastShow = z.infer<typeof workspacePendingToastShowSchema>;
export type WorkspacePendingHashChanged = z.infer<typeof workspacePendingHashChangedSchema>;
export type WorkspaceBookmarksState = z.infer<typeof workspaceBookmarksStateSchema>;
export type WorkspaceEnginesStatus = z.infer<typeof workspaceEnginesStatusSchema>;
export type WorkspacePendingViewRender = z.infer<typeof workspacePendingViewRenderSchema>;
export type WorkspaceAppBody = z.infer<typeof workspaceAppBodySchema>;