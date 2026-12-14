import { z } from 'zod';
import {
  USER_DATA_ALLOWED_COLLECTIONS,
  USER_DATA_MAX_COLLECTION_ITEMS,
  USER_DATA_TOOL_NAMES,
} from './constants.mts';

export const userDataToolNameSchema = z.enum(USER_DATA_TOOL_NAMES);

export const userDataCollectionSchema = z.enum(USER_DATA_ALLOWED_COLLECTIONS);

export const userDataGetInputSchema = z.object({
  collection: userDataCollectionSchema.describe(
    'Logical collection name (requirements, properties, appointments, developments, profile, favorite-pages).',
  ),
  id: z.string().min(1).optional().describe('Optional record identifier inside the collection.'),
});

export const userDataQueryInputSchema = z.object({
  collection: userDataCollectionSchema.describe('Logical collection name to query.'),
  filters: z
    .record(z.string(), z.unknown())
    .optional()
    .describe('Optional key-value filters matched deterministically against stored records.'),
  limit: z
    .number()
    .int()
    .positive()
    .max(USER_DATA_MAX_COLLECTION_ITEMS)
    .optional()
    .describe('Maximum number of matching records to return.'),
});

export const userDataSaveInputSchema = z.object({
  collection: userDataCollectionSchema.describe('Logical collection name to persist.'),
  id: z
    .string()
    .min(1)
    .optional()
    .describe('Optional record identifier; omit for singleton documents like requirements and profile.'),
  data: z
    .record(z.string(), z.unknown())
    .optional()
    .describe(
      'Object of fields to save (preferred inside tool argsJson; avoids double JSON escaping). For collection "requirements", omit id and include canonical English keys as applicable: operation (buy|rent|new_build|investment), buildingType (new_build|resale|indifferent), constructionPhase (off_plan|under_construction|key_ready), condition (renovated|good|needs_renovation), propertyTypes[], zones[], minPrice, maxPrice, minRooms, minBathrooms, minAreaM2, minFloor, mustHave[], dealBreakers[]. For collection "profile", omit id and use canonical English key "name" for the user name.',
    ),
  dataJson: z
    .string()
    .optional()
    .describe('Optional legacy JSON-encoded object string of fields to save when data object is omitted.'),
  merge: z
    .boolean()
    .optional()
    .default(true)
    .describe('When true (default), shallow-merges into existing record/document fields.'),
});

export const userDataDeleteInputSchema = z.object({
  collection: userDataCollectionSchema.describe('Logical collection name to delete from.'),
  id: z
    .string()
    .min(1)
    .optional()
    .describe('Optional record identifier; omit to clear the entire collection.'),
  confirmed: z.boolean().optional().default(false),
});

export const userDataCallPayloadSchema = z.object({
  callId: z.string().optional(),
  tool: userDataToolNameSchema,
  args: z.record(z.string(), z.unknown()).optional().default({}),
});

export const userDataResultSchema = z.object({
  callId: z.string().optional(),
  tool: userDataToolNameSchema,
  collection: z.string().min(1),
  ok: z.boolean(),
  data: z.unknown().optional(),
  items: z.array(z.record(z.string(), z.unknown())).optional(),
  total: z.number().optional(),
  deleted: z.boolean().optional(),
  summary: z.string(),
  timestamp: z.number(),
});

export const userDataSnapshotSchema = z.object({
  requirements: z.record(z.string(), z.unknown()).nullable(),
  profile: z.record(z.string(), z.unknown()).nullable().optional(),
  updatedAt: z.number(),
});

export const userDataEventSchema = z.object({
  eventId: z.string(),
  collection: userDataCollectionSchema,
  action: z.enum(['saved', 'deleted', 'changed']),
  origin: z.enum(['assisted', 'user']),
  summary: z.string(),
  timestamp: z.number(),
});

export const userDataErrorSchema = z.object({
  callId: z.string().optional(),
  operation: z.string(),
  message: z.string(),
  timestamp: z.number(),
});

export const userDataPendingOperationSchema = z.object({
  callId: z.string().optional(),
  tool: userDataToolNameSchema,
  collection: z.string().min(1),
  storageKey: z.string().min(1),
  id: z.string().optional(),
  filters: z.record(z.string(), z.unknown()).optional(),
  limit: z.number().optional(),
  data: z.record(z.string(), z.unknown()).optional(),
  merge: z.boolean().optional(),
  phase: z.enum(['read', 'write']),
  isInitialHydrate: z.boolean().optional(),
  pendingNextStored: z.unknown().optional(),
  pendingResult: userDataResultSchema.optional(),
});

export const userDataStorageReadSchema = z.object({
  token: z.string(),
  keys: z.array(z.string().min(1)),
});

export const userDataStorageWriteSchema = z.object({
  token: z.string(),
  entries: z.record(z.string(), z.unknown()),
});

export const userDataBodySchema = z.object({
  ready: z.boolean().optional(),
  recentCallIds: z.array(z.string()).optional(),
  pendingOperations: z.array(userDataPendingOperationSchema).optional(),
  pendingStorageRead: userDataStorageReadSchema.nullable().optional(),
  pendingStorageWrite: userDataStorageWriteSchema.nullable().optional(),
  lastSelfWrite: z
    .object({ collection: userDataCollectionSchema, timestamp: z.number() })
    .nullable()
    .optional(),
  pendingEvent: userDataEventSchema.nullable().optional(),
  lastResult: userDataResultSchema.nullable().optional(),
  lastSnapshot: userDataSnapshotSchema.nullable().optional(),
  lastError: userDataErrorSchema.nullable().optional(),
});
