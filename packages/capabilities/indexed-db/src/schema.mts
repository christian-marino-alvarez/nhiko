import { z } from 'zod';

export const inspectPayloadSchema = z.object({
  dbName: z.string().min(1),
  storeNames: z.array(z.string().min(1)).optional(),
});

export const deletePayloadSchema = z.object({
  dbName: z.string().min(1),
});

export const inspectedResultSchema = z.object({
  dbName: z.string(),
  exists: z.boolean(),
  storeCounts: z.record(z.string(), z.number().int().nonnegative()),
  timestamp: z.number(),
});

export const deletedResultSchema = z.object({
  dbName: z.string(),
  deleted: z.boolean(),
  blocked: z.boolean().optional(),
  timestamp: z.number(),
});

export const errorResultSchema = z.object({
  dbName: z.string().optional(),
  operation: z.enum(['inspect', 'delete']),
  message: z.string(),
  timestamp: z.number(),
});

export const indexedDbBodySchema = z.object({
  pendingInspected: inspectedResultSchema.nullable().optional(),
  pendingDeleted: deletedResultSchema.nullable().optional(),
  pendingError: errorResultSchema.nullable().optional(),
});
