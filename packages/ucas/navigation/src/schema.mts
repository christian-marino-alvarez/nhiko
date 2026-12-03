import { z } from 'zod';
import { NAVIGATION_TOOL_NAMES } from './constants.mjs';

export const navigationPageActionItemSchema = z.object({
  label: z.string(),
  selector: z.string().optional(),
  intent: z.string(),
});

export const navigationPageInterpretationSchema = z.object({
  facts: z.string(),
  actions: z.array(navigationPageActionItemSchema).default([]),
  updatedAt: z.number(),
});

export const navigationRecordInterpretationPayloadSchema = z.object({
  url: z.string().min(1),
  facts: z.string(),
  actions: z.array(navigationPageActionItemSchema).default([]),
  updatedAt: z.number().optional(),
});

export const navigationHistoryEntrySchema = z
  .object({
    url: z.string().describe('Visited http(s) page URL.'),
    title: z.string().describe('Resolved document title of the visited page.'),
    query: z
      .string()
      .nullable()
      .describe(
        'Exact search query text entered or executed to reach this page, or null for direct navigation.',
      ),
    context: z
      .string()
      .describe('Concise reason explaining why the user visited this page in the current search flow.'),
    interpretation: navigationPageInterpretationSchema
      .optional()
      .describe('Latest visual and DOM interpretation plus grounded interactive actions for this visited page.'),
  })
  .describe('Single contextual navigation visit entry.');

export const navigationSessionSchema = z
  .object({
    id: z.string().describe('Unique identifier of the active navigation session.'),
    aim: z
      .string()
      .nullable()
      .default(null)
      .describe(
        'Specific punctual goal assigned to the navigation session, or null when no goal is active.',
      ),
    currentTabId: z
      .number()
      .int()
      .nullable()
      .describe('Active Chrome http(s) tab ID currently tracked, or null when no web tab is active.'),
    currentWindowId: z
      .number()
      .int()
      .nullable()
      .describe('Active normal Chrome window ID owning currentTabId, or null when none is focused.'),
    history: z
      .array(navigationHistoryEntrySchema)
      .describe('Ordered contextual visit history with url, title, search query, and visit reason.'),
  })
  .describe('Active browser navigation session state owned by Navigation.');

export const navigationSyncStateSchema = z.object({
  pendingAssistantInference: z.boolean(),
  revision: z.number().int(),
  reason: z.string().nullable(),
  updatedAt: z.number(),
});

export const navigationToolNameSchema = z
  .enum(NAVIGATION_TOOL_NAMES)
  .describe('Single tool key from navigation tools.');

export const navigationExecutePayloadSchema = z.object({
  requestId: z.string().optional(),
  language: z.string().optional(),
  tool: navigationToolNameSchema,
  args: z.record(z.string(), z.unknown()).default({}),
  context: z.string().optional(),
});

export const navigationCancelPayloadSchema = z
  .object({
    reason: z.string().optional(),
  })
  .optional();

export const navigationSetSyncPayloadSchema = z.object({
  pendingAssistantInference: z.boolean(),
  reason: z.string().nullable().optional(),
});

export const navigationGetSessionPayloadSchema = z
  .object({
    requestId: z.string().optional(),
  })
  .optional();

export const navigationCallPayloadSchema = z.object({
  callId: z.string().min(1),
  requestId: z.string().optional(),
  name: z.string().min(1),
  args: z.record(z.string(), z.unknown()),
  context: z.string().optional(),
  query: z.string().nullable().optional(),
  timestamp: z.number(),
});

export const navigationEngineResultSchema = z.object({
  callId: z.string().min(1),
  requestId: z.string().optional(),
  name: z.string().min(1),
  ok: z.boolean(),
  data: z.record(z.string(), z.unknown()).optional(),
  tabId: z.number().int().nullable().optional(),
  windowId: z.number().int().nullable().optional(),
  url: z.string().optional(),
  title: z.string().optional(),
  query: z.string().nullable().optional(),
  error: z.string().optional(),
  timestamp: z.number(),
});

export const navigationEngineEventSchema = z.object({
  kind: z.enum(['page-changed', 'tab-activated', 'tab-removed', 'window-removed', 'window-focused']),
  tabId: z.number().int().nullable(),
  windowId: z.number().int().nullable(),
  url: z.string().optional(),
  title: z.string().optional(),
  query: z.string().nullable().optional(),
  source: z.enum(['assisted', 'manual']),
  assistedCallId: z.string().optional(),
  timestamp: z.number(),
});

export const navigationPageSnapshotSchema = z.object({
  tabId: z.number().int().nullable(),
  windowId: z.number().int().nullable(),
  url: z.string(),
  title: z.string(),
  query: z.string().nullable(),
  context: z.string(),
});

export const navigationCompletedResultSchema = z.object({
  requestId: z.string().optional(),
  tool: navigationToolNameSchema,
  args: z.record(z.string(), z.unknown()),
  summary: z.string(),
  session: navigationSessionSchema,
  sync: navigationSyncStateSchema,
  page: navigationPageSnapshotSchema.optional(),
  data: z.record(z.string(), z.unknown()).optional(),
  timestamp: z.number(),
});

export const navigationPageChangedResultSchema = z.object({
  source: z.enum(['assisted', 'manual']),
  tabId: z.number().int().nullable(),
  windowId: z.number().int().nullable(),
  url: z.string(),
  title: z.string(),
  query: z.string().nullable(),
  context: z.string(),
  summary: z.string(),
  session: navigationSessionSchema,
  sync: navigationSyncStateSchema,
  timestamp: z.number(),
});

export const navigationSessionUpdatedResultSchema = z.object({
  session: navigationSessionSchema,
  sync: navigationSyncStateSchema,
  reason: z.string(),
  timestamp: z.number(),
});

export const navigationSyncUpdatedResultSchema = z.object({
  sync: navigationSyncStateSchema,
  timestamp: z.number(),
});

export const navigationCancelledResultSchema = z.object({
  requestId: z.string().optional(),
  reason: z.string(),
  session: navigationSessionSchema,
  sync: navigationSyncStateSchema,
  timestamp: z.number(),
});

export const navigationFailedResultSchema = z.object({
  requestId: z.string().optional(),
  tool: navigationToolNameSchema.optional(),
  operation: z.string(),
  message: z.string(),
  session: navigationSessionSchema,
  timestamp: z.number(),
});

export const navigationActionSchema = z.object({
  tool: navigationToolNameSchema,
  args: z.record(z.string(), z.unknown()).default({}),
});

export const rawBrowserTabSchema = z.object({
  id: z.number().int().optional(),
  windowId: z.number().int().optional(),
  url: z.string().optional(),
  pendingUrl: z.string().optional(),
  title: z.string().optional(),
  active: z.boolean().optional(),
  index: z.number().int().optional(),
  status: z.string().optional(),
});

export const rawBrowserWindowSchema = z.object({
  id: z.number().int().optional(),
  type: z.string().optional(),
  focused: z.boolean().optional(),
  state: z.string().optional(),
  tabs: z.array(rawBrowserTabSchema).optional(),
});

export const engineNavigationBodySchema = z.object({
  currentTabId: z.number().int().nullable(),
  currentWindowId: z.number().int().nullable(),
  previousTabId: z.number().int().nullable(),
  previousUrl: z.string().nullable(),
  activeCall: navigationCallPayloadSchema.nullable(),
  activeCallStage: z.enum([
    'idle',
    'executing',
    'resolving-tab',
    'fallback-create',
    'fallback-back',
    'fallback-focus-previous',
  ]),
  probingTabId: z.number().int().nullable(),
  probingWindowId: z.number().int().nullable(),
  pendingAssistedTabId: z.number().int().nullable(),
  pendingAssistedCallId: z.string().nullable(),
  pendingAssistedQuery: z.string().nullable(),
  cancelledCallIds: z.array(z.string()),
  lastReportedTabId: z.number().int().nullable(),
  lastReportedUrl: z.string().nullable(),
  lastReportedTitle: z.string().nullable(),
  lastCaptureAt: z.number().nullable(),
  tabCommandId: z.number().int(),
  pendingTabCommand: z
    .object({
      signal: z.string(),
      payload: z.record(z.string(), z.unknown()),
    })
    .nullable(),
  windowCommandId: z.number().int(),
  pendingWindowCommand: z
    .object({
      signal: z.string(),
      payload: z.record(z.string(), z.unknown()),
    })
    .nullable(),
  resultPublishId: z.number().int(),
  pendingResultPublish: navigationEngineResultSchema.nullable(),
  eventPublishId: z.number().int(),
  pendingEventPublish: navigationEngineEventSchema.nullable(),
  toolsPublishId: z.number().int(),
});

export const navigationQueuedStorageOpSchema = z.object({
  kind: z.enum(['get', 'set']),
  operation: z.enum([
    'hydrate',
    'record-visit',
    'update-active-ref',
    'set-sync',
    'record-interpretation',
  ]),
  storagePayload: z.record(z.string(), z.unknown()),
  syncUpdatedResult: navigationSyncUpdatedResultSchema.nullable().optional(),
});

export const offscreenNavigationBodySchema = z.object({
  language: z.string(),
  sessionKey: z.string(),
  syncKey: z.string(),
  session: navigationSessionSchema,
  sync: navigationSyncStateSchema,
  activeStorageOp: navigationQueuedStorageOpSchema.nullable(),
  pendingStorageQueue: z.array(navigationQueuedStorageOpSchema),
  storageGetEventId: z.number().int(),
  pendingStorageGetPayload: z.record(z.string(), z.unknown()).nullable(),
  storageSetEventId: z.number().int(),
  pendingStorageSetPayload: z.record(z.string(), z.unknown()).nullable(),
  requestToken: z.number().int(),
  activeExecute: navigationExecutePayloadSchema.nullable(),
  pendingQueue: z.array(navigationExecutePayloadSchema),
  activeCallId: z.string().nullable(),
  activeTool: navigationToolNameSchema.nullable(),
  activeArgs: z.record(z.string(), z.unknown()).nullable(),
  pendingVisitContext: z.string().nullable(),
  pendingQuery: z.string().nullable(),
  engineCallEventId: z.number().int(),
  pendingEngineCall: navigationCallPayloadSchema.nullable(),
  completedEventId: z.number().int(),
  pendingCompletedResult: navigationCompletedResultSchema.nullable(),
  pageChangedEventId: z.number().int(),
  pendingPageChangedResult: navigationPageChangedResultSchema.nullable(),
  sessionUpdatedEventId: z.number().int(),
  pendingSessionUpdatedResult: navigationSessionUpdatedResultSchema.nullable(),
  syncUpdatedEventId: z.number().int(),
  pendingSyncUpdatedResult: navigationSyncUpdatedResultSchema.nullable(),
  cancelledEventId: z.number().int(),
  pendingCancelledResult: navigationCancelledResultSchema.nullable(),
  failedEventId: z.number().int(),
  pendingFailedResult: navigationFailedResultSchema.nullable(),
});
