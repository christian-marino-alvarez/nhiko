import { z } from 'zod';

export const inspectPayloadSchema = z.object({
  cacheName: z.string().min(1),
});

export const deletePayloadSchema = z.object({
  cacheName: z.string().min(1),
});

export const inspectedResultSchema = z.object({
  cacheName: z.string(),
  exists: z.boolean(),
  count: z.number().int().nonnegative(),
  keys: z.array(z.string()),
  timestamp: z.number(),
});

export const deletedResultSchema = z.object({
  cacheName: z.string(),
  deleted: z.boolean(),
  timestamp: z.number(),
});

export const errorResultSchema = z.object({
  cacheName: z.string().optional(),
  operation: z.enum(['inspect', 'delete']),
  message: z.string(),
  timestamp: z.number(),
});

export const cacheBodySchema = z.object({
  pendingInspected: inspectedResultSchema.nullable().optional(),
  pendingDeleted: deletedResultSchema.nullable().optional(),
  pendingError: errorResultSchema.nullable().optional(),
});
