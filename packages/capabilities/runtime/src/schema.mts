import { z } from 'zod';

export const clickSchema = z.object({
  tabId: z.number().optional(),
  windowId: z.number().optional(),
});
export const installSchema = z.object({
  reason: z.enum(['install', 'update', 'startup']),
  previousVersion: z.string().optional(),
});
export const openPageSchema = z.object({ path: z.string().min(1) });
export const pageOpenedSchema = z.object({
  path: z.string(), tabId: z.number().optional(),
});
export const ensureOffscreenSchema = z.object({
  path: z.string().optional(),
  reasons: z.array(z.string()).optional(),
  justification: z.string().optional(),
});
export const offscreenReadySchema = z.object({
  path: z.string(),
  reasons: z.array(z.string()),
  created: z.boolean(),
});
export const errorSchema = z.object({
  operation: z.string(), message: z.string(),
});

export const externalMessageSchema = z.object({
  action: z.enum(['nhiko.check-update', 'nhiko.apply-update', 'nhiko.open-app']),
});

export const updateAvailableSchema = z.object({
  version: z.string(),
});

export const updateCheckResponseSchema = z.object({
  installed: z.literal(true),
  currentVersion: z.string(),
  reason: z.enum(['update_available', 'no_update', 'throttled']),
  availableVersion: z.string().optional(),
});
