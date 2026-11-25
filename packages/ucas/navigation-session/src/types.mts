import type { z } from 'zod';
import type {
  navigationHistoryEntrySchema,
  navigationSessionBodySchema,
  navigationSessionClearPayloadSchema,
  navigationSessionErrorSchema,
  navigationSessionGetHistoryPayloadSchema,
  navigationSessionHistoryResultSchema,
  navigationSessionHydratePayloadSchema,
  navigationSessionHydratedResultSchema,
  navigationSessionQueuedStorageOpSchema,
  navigationSessionRecordVisitPayloadSchema,
  navigationSessionSavedResultSchema,
  navigationSessionSchema,
  navigationSessionSetSyncPayloadSchema,
  navigationSessionSyncResultSchema,
  navigationSessionUpdateActiveRefPayloadSchema,
  navigationSyncStateSchema,
} from './schema.mjs';

export type NavigationHistoryEntry = z.infer<typeof navigationHistoryEntrySchema>;
export type NavigationSessionData = z.infer<typeof navigationSessionSchema>;
export type NavigationSyncState = z.infer<typeof navigationSyncStateSchema>;
export type NavigationSessionQueuedStorageOp = z.infer<
  typeof navigationSessionQueuedStorageOpSchema
>;

export type NavigationSessionHydratePayload = z.infer<
  typeof navigationSessionHydratePayloadSchema
>;
export type NavigationSessionRecordVisitPayload = z.infer<
  typeof navigationSessionRecordVisitPayloadSchema
>;
export type NavigationSessionUpdateActiveRefPayload = z.infer<
  typeof navigationSessionUpdateActiveRefPayloadSchema
>;
export type NavigationSessionSetSyncPayload = z.infer<
  typeof navigationSessionSetSyncPayloadSchema
>;
export type NavigationSessionGetHistoryPayload = z.infer<
  typeof navigationSessionGetHistoryPayloadSchema
>;
export type NavigationSessionClearPayload = z.infer<
  typeof navigationSessionClearPayloadSchema
>;

export type NavigationSessionHydratedResult = z.infer<
  typeof navigationSessionHydratedResultSchema
>;
export type NavigationSessionSavedResult = z.infer<
  typeof navigationSessionSavedResultSchema
>;
export type NavigationSessionSyncResult = z.infer<
  typeof navigationSessionSyncResultSchema
>;
export type NavigationSessionHistoryResult = z.infer<
  typeof navigationSessionHistoryResultSchema
>;
export type NavigationSessionError = z.infer<typeof navigationSessionErrorSchema>;
export type NavigationSessionBody = z.infer<typeof navigationSessionBodySchema>;
