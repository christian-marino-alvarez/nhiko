import { z } from 'zod';

export const bookmarkPropertyInputSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  url: z.string().min(1),
  portal: z.string().optional(),
  zone: z.string().optional(),
  price: z.union([z.number(), z.string()]).optional(),
});

export const bookmarkItemSchema = z.object({
  id: z.string(),
  title: z.string(),
  url: z.string(),
  parentId: z.string().optional(),
  dateAdded: z.number().optional(),
});

export const checkPermissionPayloadSchema = z
  .object({
    requestId: z.string().optional(),
  })
  .optional();

export const requestPermissionPayloadSchema = z
  .object({
    requestId: z.string().optional(),
  })
  .optional();

export const listBookmarksPayloadSchema = z
  .object({
    language: z.string().optional(),
    requestId: z.string().optional(),
  })
  .optional();

export const syncPropertiesPayloadSchema = z
  .object({
    properties: z.array(bookmarkPropertyInputSchema).optional(),
    language: z.string().optional(),
    pruneOrphans: z.boolean().optional(),
    requestId: z.string().optional(),
  })
  .optional();

export const upsertBookmarkPayloadSchema = z.object({
  property: bookmarkPropertyInputSchema,
  language: z.string().optional(),
  requestId: z.string().optional(),
});

export const removeBookmarkPayloadSchema = z.object({
  url: z.string().optional(),
  bookmarkId: z.string().optional(),
  propertyId: z.string().optional(),
  language: z.string().optional(),
  requestId: z.string().optional(),
});

export const permissionPayloadSchema = z.object({
  granted: z.boolean(),
  canRequestInEngine: z.boolean().optional(),
  requestId: z.string().optional(),
});

export const listedPayloadSchema = z.object({
  granted: z.boolean(),
  folderId: z.string().nullable(),
  items: z.array(bookmarkItemSchema),
  requestId: z.string().optional(),
});

export const syncedPayloadSchema = z.object({
  granted: z.boolean(),
  folderId: z.string().nullable(),
  createdCount: z.number(),
  updatedCount: z.number(),
  removedCount: z.number(),
  items: z.array(bookmarkItemSchema),
  requestId: z.string().optional(),
});

export const upsertedPayloadSchema = z.object({
  granted: z.boolean(),
  folderId: z.string().nullable(),
  item: bookmarkItemSchema.nullable(),
  created: z.boolean(),
  updated: z.boolean(),
  requestId: z.string().optional(),
});

export const removedPayloadSchema = z.object({
  granted: z.boolean(),
  folderId: z.string().nullable(),
  removedCount: z.number(),
  removedIds: z.array(z.string()),
  requestId: z.string().optional(),
});

export const changedPayloadSchema = z.object({
  eventType: z.enum([
    'created',
    'changed',
    'removed',
    'moved',
    'permission-added',
    'permission-removed',
  ]),
  folderId: z.string().nullable(),
  bookmarkId: z.string().optional(),
  items: z.array(bookmarkItemSchema).optional(),
  granted: z.boolean().optional(),
});

export const errorPayloadSchema = z.object({
  operation: z.string().min(1),
  message: z.string(),
  requestId: z.string().optional(),
});

export const bookmarksBodySchema = z.object({
  granted: z.boolean(),
  folderId: z.string().nullable(),
  items: z.array(bookmarkItemSchema),
  lastSyncedAt: z.number().nullable(),
  pendingPermission: permissionPayloadSchema.nullable(),
  pendingListed: listedPayloadSchema.nullable(),
  pendingSynced: syncedPayloadSchema.nullable(),
  pendingUpserted: upsertedPayloadSchema.nullable(),
  pendingRemoved: removedPayloadSchema.nullable(),
  pendingChanged: changedPayloadSchema.nullable(),
  pendingError: errorPayloadSchema.nullable(),
});
