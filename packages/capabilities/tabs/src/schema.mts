import { z } from 'zod';
import { TAB_SEARCH_DISPOSITIONS } from './constants.mts';

// ============================================================================
// Chrome Tabs Primitive Types & Entities
// ============================================================================

export const tabMutedInfoReasonSchema = z.enum(['user', 'capture', 'extension']);

export const tabMutedInfoSchema = z.object({
  muted: z.boolean(),
  reason: tabMutedInfoReasonSchema.optional(),
  extensionId: z.string().optional(),
});

export const tabStatusSchema = z.enum(['unloaded', 'loading', 'complete']);

export const tabWindowTypeSchema = z.enum(['normal', 'popup', 'panel', 'app', 'devtools']);

/**
 * Representación tipada de `chrome.tabs.Tab`.
 */
export const tabSchema = z.object({
  id: z.number().optional(),
  index: z.number(),
  windowId: z.number(),
  openerTabId: z.number().optional(),
  selected: z.boolean().optional(),
  highlighted: z.boolean().optional(),
  active: z.boolean(),
  pinned: z.boolean(),
  audible: z.boolean().optional(),
  discarded: z.boolean().optional(),
  autoDiscardable: z.boolean().optional(),
  mutedInfo: tabMutedInfoSchema.optional(),
  url: z.string().optional(),
  pendingUrl: z.string().optional(),
  title: z.string().optional(),
  favIconUrl: z.string().optional(),
  status: tabStatusSchema.optional(),
  incognito: z.boolean(),
  width: z.number().optional(),
  height: z.number().optional(),
  sessionId: z.string().optional(),
  groupId: z.number().optional(),
});
export type Tab = z.infer<typeof tabSchema>;

// ============================================================================
// Command Input Schemas (Facade hacia chrome.tabs.*)
// ============================================================================

/** chrome.tabs.create(createProperties) */
export const createTabSchema = z.object({
  url: z.string().optional(),
  active: z.boolean().optional(),
  index: z.number().optional(),
  windowId: z.number().optional(),
  pinned: z.boolean().optional(),
  openerTabId: z.number().optional(),
});
export type CreateTab = z.infer<typeof createTabSchema>;

/** chrome.tabs.get(tabId) */
export const getTabSchema = z.object({
  tabId: z.number(),
});
export type GetTab = z.infer<typeof getTabSchema>;

/** chrome.tabs.getCurrent() */
export const getCurrentTabSchema = z.object({}).optional();
export type GetCurrentTab = z.infer<typeof getCurrentTabSchema>;

/** chrome.tabs.query(queryInfo) */
export const queryTabSchema = z.object({
  active: z.boolean().optional(),
  pinned: z.boolean().optional(),
  audible: z.boolean().optional(),
  muted: z.boolean().optional(),
  highlighted: z.boolean().optional(),
  discarded: z.boolean().optional(),
  autoDiscardable: z.boolean().optional(),
  currentWindow: z.boolean().optional(),
  lastFocusedWindow: z.boolean().optional(),
  status: tabStatusSchema.optional(),
  title: z.string().optional(),
  url: z.union([z.string(), z.array(z.string())]).optional(),
  groupId: z.number().optional(),
  windowId: z.number().optional(),
  windowType: tabWindowTypeSchema.optional(),
  index: z.number().optional(),
});
export type QueryTab = z.infer<typeof queryTabSchema>;

/** chrome.tabs.update(tabId?, updateProperties) */
export const updateTabSchema = z.object({
  tabId: z.number().optional(),
  url: z.string().optional(),
  active: z.boolean().optional(),
  highlighted: z.boolean().optional(),
  pinned: z.boolean().optional(),
  muted: z.boolean().optional(),
  openerTabId: z.number().optional(),
  autoDiscardable: z.boolean().optional(),
});
export type UpdateTab = z.infer<typeof updateTabSchema>;

/** chrome.tabs.remove(tabIds) */
export const removeTabSchema = z.object({
  tabIds: z.union([z.number(), z.array(z.number())]),
});
export type RemoveTab = z.infer<typeof removeTabSchema>;

/** chrome.tabs.reload(tabId?, reloadProperties?) */
export const reloadTabSchema = z.object({
  tabId: z.number().optional(),
  bypassCache: z.boolean().optional(),
});
export type ReloadTab = z.infer<typeof reloadTabSchema>;

/** chrome.tabs.duplicate(tabId) */
export const duplicateTabSchema = z.object({
  tabId: z.number(),
});
export type DuplicateTab = z.infer<typeof duplicateTabSchema>;

/** chrome.tabs.highlight(highlightInfo) */
export const highlightTabSchema = z.object({
  windowId: z.number().optional(),
  tabs: z.union([z.number(), z.array(z.number())]),
});
export type HighlightTab = z.infer<typeof highlightTabSchema>;

/** chrome.tabs.move(tabIds, moveProperties) */
export const moveTabSchema = z.object({
  tabIds: z.union([z.number(), z.array(z.number())]),
  index: z.number(),
  windowId: z.number().optional(),
});
export type MoveTab = z.infer<typeof moveTabSchema>;

/** chrome.tabs.goBack(tabId?) */
export const goBackTabSchema = z.object({
  tabId: z.number().optional(),
});
export type GoBackTab = z.infer<typeof goBackTabSchema>;

/** chrome.tabs.goForward(tabId?) */
export const goForwardTabSchema = z.object({
  tabId: z.number().optional(),
});
export type GoForwardTab = z.infer<typeof goForwardTabSchema>;

/** chrome.tabs.discard(tabId?) */
export const discardTabSchema = z.object({
  tabId: z.number().optional(),
});
export type DiscardTab = z.infer<typeof discardTabSchema>;

/** chrome.tabs.group(options) */
export const groupTabSchema = z.object({
  tabIds: z.union([z.number(), z.array(z.number())]),
  groupId: z.number().optional(),
  createProperties: z
    .object({
      windowId: z.number().optional(),
    })
    .optional(),
});
export type GroupTab = z.infer<typeof groupTabSchema>;

/** chrome.tabs.ungroup(tabIds) */
export const ungroupTabSchema = z.object({
  tabIds: z.union([z.number(), z.array(z.number())]),
});
export type UngroupTab = z.infer<typeof ungroupTabSchema>;

/** chrome.tabs.captureVisibleTab(windowId?, options?) */
export const captureVisibleTabSchema = z.object({
  windowId: z.number().optional(),
  tabId: z.number().optional(),
  url: z.string().optional(),
  requestId: z.string().optional(),
  format: z.enum(['jpeg', 'png']).optional(),
  quality: z.number().min(0).max(100).optional(),
  timeoutMs: z.number().int().positive().max(30000).optional(),
});
export type CaptureVisibleTab = z.infer<typeof captureVisibleTabSchema>;

/** chrome.search.query(queryInfo) */
export const searchTabSchema = z.object({
  text: z.string().min(1),
  disposition: z.enum(TAB_SEARCH_DISPOSITIONS).optional(),
  tabId: z.number().int().positive().optional(),
});
export type SearchTabPayload = z.infer<typeof searchTabSchema>;

// ============================================================================
// Output Schemas (Resultados de comandos)
// ============================================================================

export const tabRemovedResultSchema = z.object({
  tabIds: z.array(z.number()),
});
export type TabRemovedResult = z.infer<typeof tabRemovedResultSchema>;

export const tabReloadedResultSchema = z.object({
  tabId: z.number().optional(),
});
export type TabReloadedResult = z.infer<typeof tabReloadedResultSchema>;

export const tabNavigatedHistoryResultSchema = z.object({
  tabId: z.number().optional(),
});
export type TabNavigatedHistoryResult = z.infer<typeof tabNavigatedHistoryResultSchema>;

export const tabHighlightedResultSchema = z.object({
  windowId: z.number().optional(),
  tabIds: z.array(z.number()),
});
export type TabHighlightedResult = z.infer<typeof tabHighlightedResultSchema>;

export const tabGroupedResultSchema = z.object({
  groupId: z.number(),
});
export type TabGroupedResult = z.infer<typeof tabGroupedResultSchema>;

export const tabUngroupedResultSchema = z.object({
  tabIds: z.array(z.number()),
});
export type TabUngroupedResult = z.infer<typeof tabUngroupedResultSchema>;

export const capturedVisibleTabResultSchema = z.object({
  dataUrl: z.string(),
  windowId: z.number().optional(),
  tabId: z.number().optional(),
  url: z.string().optional(),
  requestId: z.string().optional(),
});
export type CapturedVisibleTabResult = z.infer<typeof capturedVisibleTabResultSchema>;

export const tabSearchedResultSchema = z.object({
  searched: z.boolean(),
  text: z.string(),
  disposition: z.enum(TAB_SEARCH_DISPOSITIONS).optional(),
  tabId: z.number().int().positive().optional(),
});
export type TabSearchedResult = z.infer<typeof tabSearchedResultSchema>;

export const tabsErrorSchema = z.object({
  operation: z.string(),
  message: z.string(),
  tabId: z.number().optional(),
});
export type TabsError = z.infer<typeof tabsErrorSchema>;

// ============================================================================
// Event Schemas (chrome.tabs.on* listeners)
// ============================================================================

export const tabChangeInfoSchema = z.object({
  status: tabStatusSchema.optional(),
  url: z.string().optional(),
  pinned: z.boolean().optional(),
  audible: z.boolean().optional(),
  discarded: z.boolean().optional(),
  autoDiscardable: z.boolean().optional(),
  mutedInfo: tabMutedInfoSchema.optional(),
  favIconUrl: z.string().optional(),
  title: z.string().optional(),
  groupId: z.number().optional(),
});

export const tabOnUpdatedEventSchema = z.object({
  tabId: z.number(),
  changeInfo: tabChangeInfoSchema,
  tab: tabSchema,
});
export type TabOnUpdatedEvent = z.infer<typeof tabOnUpdatedEventSchema>;

export const tabMoveInfoSchema = z.object({
  windowId: z.number(),
  fromIndex: z.number(),
  toIndex: z.number(),
});

export const tabOnMovedEventSchema = z.object({
  tabId: z.number(),
  moveInfo: tabMoveInfoSchema,
});
export type TabOnMovedEvent = z.infer<typeof tabOnMovedEventSchema>;

export const tabOnActivatedEventSchema = z.object({
  tabId: z.number(),
  windowId: z.number(),
});
export type TabOnActivatedEvent = z.infer<typeof tabOnActivatedEventSchema>;

export const tabOnHighlightedEventSchema = z.object({
  windowId: z.number(),
  tabIds: z.array(z.number()),
});
export type TabOnHighlightedEvent = z.infer<typeof tabOnHighlightedEventSchema>;

export const tabDetachInfoSchema = z.object({
  oldWindowId: z.number(),
  oldPosition: z.number(),
});

export const tabOnDetachedEventSchema = z.object({
  tabId: z.number(),
  detachInfo: tabDetachInfoSchema,
});
export type TabOnDetachedEvent = z.infer<typeof tabOnDetachedEventSchema>;

export const tabAttachInfoSchema = z.object({
  newWindowId: z.number(),
  newPosition: z.number(),
});

export const tabOnAttachedEventSchema = z.object({
  tabId: z.number(),
  attachInfo: tabAttachInfoSchema,
});
export type TabOnAttachedEvent = z.infer<typeof tabOnAttachedEventSchema>;

export const tabRemoveInfoSchema = z.object({
  windowId: z.number(),
  isWindowClosing: z.boolean(),
});

export const tabOnRemovedEventSchema = z.object({
  tabId: z.number(),
  removeInfo: tabRemoveInfoSchema,
});
export type TabOnRemovedEvent = z.infer<typeof tabOnRemovedEventSchema>;

export const tabOnReplacedEventSchema = z.object({
  addedTabId: z.number(),
  removedTabId: z.number(),
});
export type TabOnReplacedEvent = z.infer<typeof tabOnReplacedEventSchema>;
