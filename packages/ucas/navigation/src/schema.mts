import { z } from 'zod';

export const navigationHistoryEntrySchema = z.object({
  id: z.string().min(1),
  tabId: z.number().int(),
  windowId: z.number().int().optional(),
  url: z.string().min(1),
  title: z.string().optional(),
  timestamp: z.number(),
  transition: z.enum(['navigation', 'search', 'activation', 'restoration']).optional(),
});

export const navigationTabSummarySchema = z.object({
  tabId: z.number().int(),
  windowId: z.number().int(),
  url: z.string(),
  title: z.string().optional(),
  active: z.boolean(),
  status: z.string().optional(),
});

export const navigationSessionSchema = z.object({
  activeTabId: z.number().int().optional(),
  activeWindowId: z.number().int().optional(),
  currentUrl: z.string().optional(),
  currentTitle: z.string().optional(),
  status: z.enum(['loading', 'complete']).optional(),
  openTabsCount: z.number().int(),
  historyCount: z.number().int(),
  timestamp: z.number(),
});

export const navigationErrorSchema = z.object({
  operation: z.string().min(1),
  message: z.string(),
});

export const navigationBodySchema = z.object({
  activeTabId: z.number().int().optional(),
  activeWindowId: z.number().int().optional(),
  currentUrl: z.string().optional(),
  currentTitle: z.string().optional(),
  status: z.enum(['loading', 'complete']).optional(),
  history: z.array(navigationHistoryEntrySchema),
  openTabs: z.array(navigationTabSummarySchema),
  lastRecordedEntry: navigationHistoryEntrySchema.optional(),
  lastSessionSnapshot: navigationSessionSchema.optional(),
  lastError: navigationErrorSchema.optional(),
  isExploring: z.boolean().optional(),
  windowLifecycleSyncAt: z.number().optional(),
  windowLifecycleSyncId: z.number().optional(),
});

export const navigationNavigateSchema = z.object({
  url: z.string().min(1),
  tabId: z.number().int().optional(),
  newTab: z.boolean().optional(),
});

export const navigationSearchSchema = z.object({
  query: z.string().min(1),
  engineUrl: z.string().url().optional(),
  newTab: z.boolean().optional(),
});

export const navigationBackSchema = z.object({
  tabId: z.number().int().optional(),
});

export const navigationForwardSchema = z.object({
  tabId: z.number().int().optional(),
});

export const navigationReloadSchema = z.object({
  tabId: z.number().int().optional(),
  bypassCache: z.boolean().optional(),
});

export const navigationOpenSchema = z.object({
  url: z.string().optional(),
  active: z.boolean().optional(),
});

export const navigationCloseSchema = z.object({
  tabId: z.number().int().optional(),
});

export const navigationFocusSchema = z.object({
  tabId: z.number().int().optional(),
  windowId: z.number().int().optional(),
  query: z.string().optional(),
  url: z.string().optional(),
});

export const navigationGetSessionSchema = z
  .object({
    timestamp: z.number().optional(),
  })
  .optional();

export const navigationGetHistorySchema = z
  .object({
    limit: z.number().int().positive().optional(),
  })
  .optional();

export const navigationClearHistorySchema = z
  .object({
    timestamp: z.number().optional(),
  })
  .optional();

export const navigationNavigatedSchema = z.object({
  tabId: z.number().int().optional(),
  url: z.string(),
  timestamp: z.number(),
});

export const navigationLoadedSchema = z.object({
  tabId: z.number().int(),
  url: z.string(),
  title: z.string().optional(),
  timestamp: z.number(),
});

export const navigationRecordedSchema = z.object({
  entry: navigationHistoryEntrySchema,
});

export const navigationHistorySchema = z.object({
  history: z.array(navigationHistoryEntrySchema),
  total: z.number().int(),
});

export const navigationHistoryClearedSchema = z.object({
  timestamp: z.number(),
});

export const navigationOpenedSchema = z.object({
  tabId: z.number().int(),
  url: z.string().optional(),
  timestamp: z.number(),
});

export const navigationClosedSchema = z.object({
  tabId: z.number().int(),
  timestamp: z.number(),
});

export const navigationFocusedSchema = z.object({
  tabId: z.number().int(),
  windowId: z.number().int().optional(),
  timestamp: z.number(),
});

export const navigationReloadedSchema = z.object({
  tabId: z.number().int(),
  timestamp: z.number(),
});

export const navigationToolDefinitionSchema = z.object({
  name: z.string().min(1),
  description: z.string(),
  parameters: z.record(z.string(), z.string()),
  context: z.string().optional(),
  intention: z.string().optional(),
  proposito: z.string().optional(),
});

export type NavigationToolDefinition = z.infer<typeof navigationToolDefinitionSchema>;
