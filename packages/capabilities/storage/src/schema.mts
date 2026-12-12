import { z } from 'zod';

export const bodySchema = z.object({});
export type Body = z.infer<typeof bodySchema>;

export const storageAreaSchema = z.enum(['local', 'session']);

export const getPayloadSchema = z.union([
  z.object({
    key: z.string().min(1),
    keys: z.undefined().optional(),
    all: z.undefined().optional(),
    area: storageAreaSchema.optional(),
  }),
  z.object({
    keys: z.array(z.string().min(1)),
    key: z.undefined().optional(),
    all: z.undefined().optional(),
    area: storageAreaSchema.optional(),
  }),
  z.object({
    all: z.literal(true),
    key: z.undefined().optional(),
    keys: z.undefined().optional(),
    area: storageAreaSchema.optional(),
  }),
]);

export const gotPayloadSchema = z.object({
  key: z.string().optional(),
  value: z.unknown().optional(),
  entries: z.record(z.string(), z.unknown()).optional(),
  all: z.boolean().optional(),
  area: storageAreaSchema.optional(),
  timestamp: z.number().optional(),
});

export const setPayloadSchema = z.union([
  z.object({
    key: z.string().min(1),
    value: z.unknown(),
    entries: z.undefined().optional(),
  }),
  z.object({
    entries: z.record(z.string(), z.unknown()),
    key: z.undefined().optional(),
    value: z.undefined().optional(),
  }),
]);

export const setCompletedPayloadSchema = z.object({
  key: z.string().optional(),
  entries: z.record(z.string(), z.unknown()).optional(),
  timestamp: z.number(),
});

export const removePayloadSchema = z.union([
  z.object({
    key: z.string().min(1),
    keys: z.undefined().optional(),
  }),
  z.object({
    keys: z.array(z.string().min(1)),
    key: z.undefined().optional(),
  }),
]);

export const removedPayloadSchema = z.object({
  key: z.string().optional(),
  keys: z.array(z.string()).optional(),
  timestamp: z.number(),
});

export const clearPayloadSchema = z
  .object({
    timestamp: z.number().optional(),
  })
  .optional();

export const clearedPayloadSchema = z.object({
  timestamp: z.number(),
});

export const storageChangeItemSchema = z.object({
  oldValue: z.unknown().optional(),
  newValue: z.unknown().optional(),
});

export const changedPayloadSchema = z.object({
  key: z.string().optional(),
  oldValue: z.unknown().optional(),
  newValue: z.unknown().optional(),
  changes: z.record(z.string(), storageChangeItemSchema).optional(),
  areaName: z.enum(['local', 'session', 'sync', 'managed']),
});

export const errorPayloadSchema = z.object({
  operation: z.string().min(1),
  message: z.string(),
});

