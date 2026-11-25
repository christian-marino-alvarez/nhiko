import type { z } from 'zod';
import type {
  engineNavigationBodySchema,
  navigationActionSchema,
  navigationCallPayloadSchema,
  navigationCancelPayloadSchema,
  navigationCancelledResultSchema,
  navigationCompletedResultSchema,
  navigationEngineEventSchema,
  navigationEngineResultSchema,
  navigationFailedResultSchema,
  navigationGetSessionPayloadSchema,
  navigationHistoryEntrySchema,
  navigationLlmResponseSchema,
  navigationPageChangedResultSchema,
  navigationPageSnapshotSchema,
  navigationQueuedStorageOpSchema,
  navigationRequestPayloadSchema,
  navigationSessionSchema,
  navigationSessionStateDeltaSchema,
  navigationSessionUpdatedResultSchema,
  navigationSetSyncPayloadSchema,
  navigationSyncStateSchema,
  navigationSyncUpdatedResultSchema,
  navigationToolNameSchema,
  offscreenNavigationBodySchema,
  rawBrowserTabSchema,
  rawBrowserWindowSchema,
} from './schema.mjs';

export type NavigationHistoryEntry = z.infer<typeof navigationHistoryEntrySchema>;
export type NavigationSessionData = z.infer<typeof navigationSessionSchema>;
export type NavigationSyncState = z.infer<typeof navigationSyncStateSchema>;
export type NavigationQueuedStorageOp = z.infer<typeof navigationQueuedStorageOpSchema>;

export type RawBrowserTab = z.infer<typeof rawBrowserTabSchema>;
export type RawBrowserWindow = z.infer<typeof rawBrowserWindowSchema>;

export type NavigationToolName = z.infer<typeof navigationToolNameSchema>;
export type NavigationRequestPayload = z.infer<typeof navigationRequestPayloadSchema>;
export type NavigationCancelPayload = z.infer<typeof navigationCancelPayloadSchema>;
export type NavigationSetSyncPayload = z.infer<typeof navigationSetSyncPayloadSchema>;
export type NavigationGetSessionPayload = z.infer<typeof navigationGetSessionPayloadSchema>;
export type NavigationCallPayload = z.infer<typeof navigationCallPayloadSchema>;
export type NavigationEngineResult = z.infer<typeof navigationEngineResultSchema>;
export type NavigationEngineEvent = z.infer<typeof navigationEngineEventSchema>;
export type NavigationPageSnapshot = z.infer<typeof navigationPageSnapshotSchema>;
export type NavigationCompletedResult = z.infer<typeof navigationCompletedResultSchema>;
export type NavigationPageChangedResult = z.infer<typeof navigationPageChangedResultSchema>;
export type NavigationSessionUpdatedResult = z.infer<typeof navigationSessionUpdatedResultSchema>;
export type NavigationSyncUpdatedResult = z.infer<typeof navigationSyncUpdatedResultSchema>;
export type NavigationCancelledResult = z.infer<typeof navigationCancelledResultSchema>;
export type NavigationFailedResult = z.infer<typeof navigationFailedResultSchema>;
export type NavigationAction = z.infer<typeof navigationActionSchema>;
export type NavigationSessionStateDelta = z.infer<typeof navigationSessionStateDeltaSchema>;
export type NavigationLlmResponse = z.infer<typeof navigationLlmResponseSchema>;
export type EngineNavigationBody = z.infer<typeof engineNavigationBodySchema>;
export type OffscreenNavigationBody = z.infer<typeof offscreenNavigationBodySchema>;
