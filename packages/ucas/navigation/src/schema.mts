import { z } from 'zod';
import { NAVIGATION_TOOL_NAMES } from './constants.mts';

export const navigationToolNameSchema = z.enum(NAVIGATION_TOOL_NAMES);

export const navigationSourceSchema = z.enum(['assisted', 'manual']);

export const navigateInputSchema = z.object({
  url: z.string().url().describe('Destination http(s) URL.'),
  tabId: z.number().int().positive().optional().describe('Optional target tab ID.'),
  windowId: z.number().int().positive().optional().describe('Optional target window ID.'),
  newTab: z.boolean().optional().describe('Open URL in a new tab when true.'),
});

export const searchInputSchema = z.object({
  query: z.string().min(1).describe('Search query text for the browser default search engine.'),
  disposition: z
    .enum(['CURRENT_TAB', 'NEW_TAB', 'NEW_WINDOW'])
    .optional()
    .describe('Where to display search results (defaults to NEW_TAB).'),
  tabId: z.number().int().positive().optional().describe('Optional target tab ID.'),
});

export const goBackInputSchema = z.object({
  tabId: z.number().int().positive().optional().describe('Optional target tab ID.'),
});

export const goForwardInputSchema = z.object({
  tabId: z.number().int().positive().optional().describe('Optional target tab ID.'),
});

export const reloadInputSchema = z.object({
  tabId: z.number().int().positive().optional().describe('Optional target tab ID.'),
  bypassCache: z.boolean().optional().describe('Bypass browser cache when true.'),
});

export const openTabInputSchema = z.object({
  url: z.string().url().optional().describe('Optional destination http(s) URL.'),
  windowId: z.number().int().positive().optional().describe('Optional target window ID.'),
  active: z.boolean().optional().describe('Focus newly created tab (default true).'),
});

export const closeTabInputSchema = z.object({
  tabId: z.number().int().positive().optional().describe('Optional target tab ID to close.'),
});

export const focusTabInputSchema = z.object({
  tabId: z.number().int().positive().describe('Tab ID to activate and focus.'),
  windowId: z.number().int().positive().optional().describe('Optional hosting window ID.'),
});

export const getTabsInputSchema = z.object({
  windowId: z.number().int().positive().optional().describe('Filter tabs by window ID.'),
  active: z.boolean().optional().describe('Filter by active state.'),
});

export const getActiveTabInputSchema = z.object({
  windowId: z.number().int().positive().optional().describe('Target window ID for active tab lookup.'),
});

export const openWindowInputSchema = z.object({
  url: z.string().url().optional().describe('Optional initial http(s) URL.'),
  focused: z.boolean().optional().describe('Focus newly created window (default true).'),
});

export const captureVisibleInputSchema = z.object({
  windowId: z.number().int().positive().optional().describe('Optional browser windowId.'),
  format: z.enum(['jpeg', 'png']).optional().describe('Screenshot image format (default jpeg).'),
  quality: z.number().int().min(10).max(100).optional().describe('JPEG quality (default 65).'),
});

export const closeWindowInputSchema = z.object({
  windowId: z.number().int().positive().optional().describe('Window ID to close (defaults to current).'),
});

export const focusWindowInputSchema = z.object({
  windowId: z.number().int().positive().describe('Window ID to focus.'),
});

export const getWindowsInputSchema = z.object({
  populate: z.boolean().optional().describe('Include tabs array in each window result.'),
});

export const getCurrentWindowInputSchema = z.object({
  populate: z.boolean().optional().describe('Include tabs array in current window result.'),
});

export const getSessionInputSchema = z.object({});

export const navigationHistoryEntrySchema = z.object({
  url: z.string(),
  title: z.string().optional(),
  tabId: z.number().optional(),
  windowId: z.number().optional(),
  visitedAt: z.number(),
});

export const navigationViewportElementSchema = z.object({
  label: z.string(),
  kind: z.string().optional(),
  x: z.number().min(0).max(1000),
  y: z.number().min(0).max(1000),
  px: z.number().nonnegative().optional(),
  py: z.number().nonnegative().optional(),
  checked: z.boolean().optional(),
  value: z.string().optional(),
  source: z.enum(['dom', 'visual']).optional(),
});

export const navigationViewportStateSchema = z.object({
  url: z.string(),
  tabId: z.number().int().positive().nullable().optional(),
  viewport: z.object({
    width: z.number().nonnegative(),
    height: z.number().nonnegative(),
  }),
  scrollX: z.number().nonnegative().default(0),
  scrollY: z.number().nonnegative().default(0),
  maxScrollX: z.number().nonnegative().default(0),
  maxScrollY: z.number().nonnegative().default(0),
  elements: z.array(navigationViewportElementSchema).default([]),
  updatedAt: z.number(),
});

export const navigationPageEventPayloadSchema = z.object({
  kind: z.enum(['load', 'scroll', 'click', 'error']),
  tabId: z.number().int().positive().optional(),
  url: z.string(),
  title: z.string().optional(),
  viewport: z.object({
    width: z.number().nonnegative(),
    height: z.number().nonnegative(),
  }),
  scrollX: z.number().nonnegative().optional(),
  scrollY: z.number().nonnegative(),
  maxScrollX: z.number().nonnegative().optional(),
  maxScrollY: z.number().nonnegative().optional(),
  direction: z.enum(['up', 'down']).optional(),
  message: z.string().optional(),
  elements: z.array(navigationViewportElementSchema).optional(),
  source: z.enum(['user', 'assisted']),
  timestamp: z.number(),
});

export const setSessionInputSchema = z.object({
  currentWindowId: z.number().int().positive().nullable().optional(),
  currentTabId: z.number().int().positive().nullable().optional(),
  currentUrl: z.string().nullable().optional(),
  currentTitle: z.string().nullable().optional(),
  viewportState: navigationViewportStateSchema.nullable().optional(),
  mergeVisualElements: z
    .object({
      url: z.string(),
      elements: z.array(navigationViewportElementSchema),
      updatedAt: z.number(),
    })
    .optional(),
  appendVisit: navigationHistoryEntrySchema
    .omit({ visitedAt: true })
    .extend({ visitedAt: z.number().optional() })
    .optional(),
});

export const deleteSessionInputSchema = z.object({});

export const navigationSessionDataSchema = z.object({
  currentWindowId: z.number().nullable(),
  currentTabId: z.number().nullable(),
  currentUrl: z.string().nullable(),
  currentTitle: z.string().nullable(),
  viewportState: navigationViewportStateSchema.nullable().default(null),
  history: z.array(navigationHistoryEntrySchema),
  updatedAt: z.number(),
});

export const navigationExecutePayloadSchema = z.object({
  requestId: z.string().optional(),
  language: z.string().optional(),
  tool: navigationToolNameSchema,
  args: z.record(z.string(), z.unknown()).optional().default({}),
  visitContext: z.string().optional(),
});

export const navigationCancelPayloadSchema = z.object({
  reason: z.string().optional(),
});

export const navigationGetSessionPayloadSchema = z.object({
  requestId: z.string().optional(),
});

export const navigationCallPayloadSchema = z.object({
  callId: z.string().min(1),
  requestId: z.string().optional(),
  name: navigationToolNameSchema,
  args: z.record(z.string(), z.unknown()).optional().default({}),
});

export const navigationCallResultPayloadSchema = z.object({
  callId: z.string().min(1),
  requestId: z.string().optional(),
  name: navigationToolNameSchema,
  ok: z.boolean(),
  tabId: z.number().nullable().optional(),
  windowId: z.number().nullable().optional(),
  url: z.string().optional(),
  title: z.string().optional(),
  data: z.record(z.string(), z.unknown()).optional(),
  error: z.string().optional(),
  timestamp: z.number(),
});

export const navigationBrowserEventPayloadSchema = z.object({
  kind: z.enum(['page-changed', 'tab-removed', 'window-removed', 'focus-changed', 'session-sync']),
  tabId: z.number().nullable().optional(),
  windowId: z.number().nullable().optional(),
  url: z.string().nullable().optional(),
  title: z.string().nullable().optional(),
  source: navigationSourceSchema.optional(),
  timestamp: z.number(),
});

export const navigationCompletedResultSchema = z.object({
  requestId: z.string().optional(),
  tool: navigationToolNameSchema,
  args: z.record(z.string(), z.unknown()).optional(),
  summary: z.string(),
  session: navigationSessionDataSchema,
  data: z.record(z.string(), z.unknown()).optional(),
  timestamp: z.number(),
});

export const navigationPageChangedResultSchema = z.object({
  tabId: z.number().nullable().optional(),
  windowId: z.number().nullable().optional(),
  url: z.string(),
  title: z.string(),
  source: navigationSourceSchema,
  context: z.string().optional(),
  summary: z.string(),
  session: navigationSessionDataSchema,
  timestamp: z.number(),
});

export const navigationSessionUpdatedResultSchema = z.object({
  requestId: z.string().optional(),
  session: navigationSessionDataSchema,
  timestamp: z.number(),
});

export const navigationCancelledResultSchema = z.object({
  reason: z.string().optional(),
  cancelledTools: z.array(navigationToolNameSchema).optional(),
  session: navigationSessionDataSchema,
  timestamp: z.number(),
});

export const navigationFailedResultSchema = z.object({
  requestId: z.string().optional(),
  tool: navigationToolNameSchema.optional(),
  operation: z.string(),
  message: z.string(),
  session: navigationSessionDataSchema,
  timestamp: z.number(),
});

export const engineNavigationPendingCommandSchema = z.object({
  token: z.string(),
  signal: z.string(),
  payload: z.record(z.string(), z.unknown()),
});

export const engineNavigationBodySchema = z.object({
  ready: z.boolean().optional(),
  currentWindowId: z.number().nullable().optional(),
  currentTabId: z.number().nullable().optional(),
  previousTabId: z.number().nullable().optional(),
  currentUrl: z.string().nullable().optional(),
  currentTitle: z.string().nullable().optional(),
  probingTabId: z.number().nullable().optional(),
  probingWindowId: z.number().nullable().optional(),
  activeCall: navigationCallPayloadSchema.nullable().optional(),
  pendingQueue: z.array(navigationCallPayloadSchema).optional(),
  pendingTabCommand: engineNavigationPendingCommandSchema.nullable().optional(),
  pendingWindowCommand: engineNavigationPendingCommandSchema.nullable().optional(),
  pendingResultPublish: navigationCallResultPayloadSchema.nullable().optional(),
  pendingEventPublish: navigationBrowserEventPayloadSchema.nullable().optional(),
});

export const navigationStorageReadSchema = z.object({
  token: z.string(),
  keys: z.array(z.string().min(1)),
});

export const navigationStorageWriteSchema = z.object({
  token: z.string(),
  entries: z.record(z.string(), z.unknown()),
});

export const navigationCommunicationReadSchema = z.object({
  token: z.string(),
  events: z.array(z.string().min(1)),
});

export const offscreenNavigationBodySchema = z.object({
  ready: z.boolean().optional(),
  hydrated: z.boolean().optional(),
  session: navigationSessionDataSchema.nullable().optional(),
  activeExecute: navigationExecutePayloadSchema.nullable().optional(),
  pendingExecuteQueue: z.array(navigationExecutePayloadSchema).optional(),
  pendingEngineCall: navigationCallPayloadSchema.nullable().optional(),
  pendingCommunicationRead: navigationCommunicationReadSchema.nullable().optional(),
  pendingStorageRead: navigationStorageReadSchema.nullable().optional(),
  pendingStorageWrite: navigationStorageWriteSchema.nullable().optional(),
  lastCompleted: navigationCompletedResultSchema.nullable().optional(),
  lastPageChanged: navigationPageChangedResultSchema.nullable().optional(),
  lastSessionUpdated: navigationSessionUpdatedResultSchema.nullable().optional(),
  lastCancelled: navigationCancelledResultSchema.nullable().optional(),
  lastFailed: navigationFailedResultSchema.nullable().optional(),
});
