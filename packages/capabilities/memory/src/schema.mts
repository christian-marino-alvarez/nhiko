import { z } from 'zod';
import {
  DEFAULT_MAX_ENTRIES,
  DEFAULT_NAMESPACE,
} from './constants.mts';

export const cachedComponentSchema = z
  .object({
    id: z.string().min(1),
    parentId: z.string().min(1),
    component: z.string().min(1),
  })
  .passthrough();

export const templateRecordSchema = z.object({
  key: z.string().min(1),
  rootElementId: z.string().optional(),
  title: z.string().optional(),
  language: z.string().optional(),
  purpose: z.string().optional(),
  intention: z.string().optional(),
  limits: z.array(z.string()).readonly().optional(),
  components: z.array(cachedComponentSchema).min(1).readonly(),
  updatedAt: z.number(),
});

export const getPayloadSchema = z.object({
  key: z.string().optional(),
  rootElementId: z.string().optional(),
  language: z.string().optional(),
  purpose: z.string().optional(),
  intention: z.string().optional(),
  limits: z.array(z.string()).readonly().optional(),
});

export const foundResultSchema = z.object({
  key: z.string().min(1),
  hit: z.boolean(),
  template: templateRecordSchema.optional(),
});

export const savePayloadSchema = z.object({
  key: z.string().optional(),
  rootElementId: z.string().optional(),
  title: z.string().optional(),
  language: z.string().optional(),
  purpose: z.string().optional(),
  intention: z.string().optional(),
  limits: z.array(z.string()).readonly().optional(),
  components: z.array(cachedComponentSchema).min(1).readonly(),
});

export const savedResultSchema = z.object({
  key: z.string().min(1),
  saved: z.boolean(),
  template: templateRecordSchema,
});

export const removePayloadSchema = z.object({
  key: z.string().min(1),
});

export const removedResultSchema = z.object({
  key: z.string().min(1),
  removed: z.boolean(),
});

export const clearPayloadSchema = z.object({}).passthrough().optional();

export const clearedResultSchema = z.object({
  cleared: z.boolean(),
});

export const errorResultSchema = z.object({
  error: z.string(),
  key: z.string().optional(),
});

export const bodySchema = z.object({
  id: z.string().optional(),
  namespace: z.string().default(DEFAULT_NAMESPACE).optional(),
  maxEntries: z.number().int().positive().default(DEFAULT_MAX_ENTRIES).optional(),
});

export type CachedComponent = z.infer<typeof cachedComponentSchema>;
export type TemplateRecord = z.infer<typeof templateRecordSchema>;
export type GetPayload = z.infer<typeof getPayloadSchema>;
export type FoundResult = z.infer<typeof foundResultSchema>;
export type SavePayload = z.infer<typeof savePayloadSchema>;
export type SavedResult = z.infer<typeof savedResultSchema>;
export type RemovePayload = z.infer<typeof removePayloadSchema>;
export type RemovedResult = z.infer<typeof removedResultSchema>;
export type ClearPayload = z.infer<typeof clearPayloadSchema>;
export type ClearedResult = z.infer<typeof clearedResultSchema>;
export type ErrorResult = z.infer<typeof errorResultSchema>;
export type Body = z.infer<typeof bodySchema>;

