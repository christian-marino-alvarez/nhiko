import type { z } from 'zod';
import type {
  bookmarkItemSchema,
  bookmarkPropertyInputSchema,
  bookmarksBodySchema,
  changedPayloadSchema,
  checkPermissionPayloadSchema,
  errorPayloadSchema,
  listBookmarksPayloadSchema,
  listedPayloadSchema,
  permissionPayloadSchema,
  removeBookmarkPayloadSchema,
  removedPayloadSchema,
  requestPermissionPayloadSchema,
  syncPropertiesPayloadSchema,
  syncedPayloadSchema,
  upsertBookmarkPayloadSchema,
  upsertedPayloadSchema,
} from './schema.mts';

export type BookmarkPropertyInput = z.infer<typeof bookmarkPropertyInputSchema>;
export type BookmarkItem = z.infer<typeof bookmarkItemSchema>;
export type CheckPermissionPayload = z.infer<typeof checkPermissionPayloadSchema>;
export type RequestPermissionPayload = z.infer<typeof requestPermissionPayloadSchema>;
export type ListBookmarksPayload = z.infer<typeof listBookmarksPayloadSchema>;
export type SyncPropertiesPayload = z.infer<typeof syncPropertiesPayloadSchema>;
export type UpsertBookmarkPayload = z.infer<typeof upsertBookmarkPayloadSchema>;
export type RemoveBookmarkPayload = z.infer<typeof removeBookmarkPayloadSchema>;
export type PermissionPayload = z.infer<typeof permissionPayloadSchema>;
export type ListedPayload = z.infer<typeof listedPayloadSchema>;
export type SyncedPayload = z.infer<typeof syncedPayloadSchema>;
export type UpsertedPayload = z.infer<typeof upsertedPayloadSchema>;
export type RemovedPayload = z.infer<typeof removedPayloadSchema>;
export type ChangedPayload = z.infer<typeof changedPayloadSchema>;
export type ErrorPayload = z.infer<typeof errorPayloadSchema>;
export type BookmarksBody = z.infer<typeof bookmarksBodySchema>;
