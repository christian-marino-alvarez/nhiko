import { z } from 'zod';

export const platformSchema = z.enum(['desktop', 'ios', 'android']);

export const extensionStateSchema = z.enum([
  'not_installed',
  'no_update',
  'update_available',
  'throttled',
]);

export const languageSchema = z.enum(['es', 'en']);

export const viewSchema = z.enum(['landing', 'privacy']);

export const emptyRequestSchema = z.object({}).optional();

export const bridgeStatusSchema = z.object({
  platform: platformSchema,
  extensionState: extensionStateSchema,
  currentVersion: z.string().optional(),
  availableVersion: z.string().optional(),
  domain: z.string(),
  language: languageSchema,
  initialView: viewSchema,
  extensionConfigured: z.boolean(),
});

export const reloadingResultSchema = z.object({
  reloading: z.boolean(),
  targetVersion: z.string().optional(),
});

export const openedResultSchema = z.object({
  opened: z.boolean(),
});

export const errorSchema = z.object({
  operation: z.string(),
  message: z.string(),
});

export const bodySchema = z.object({
  extensionId: z.string().optional(),
  chromeStoreUrl: z.string().optional(),
});
