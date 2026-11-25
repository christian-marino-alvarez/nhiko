import { z } from 'zod';
import {
  MAX_NAVIGATION_HISTORY_ENTRIES,
  MAX_PROMPT_HISTORY_ENTRIES,
  NAVIGATION_SESSION_STORAGE_KEY,
  NAVIGATION_SYNC_STORAGE_KEY,
} from './constants.mjs';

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
  })
  .describe('Single contextual navigation visit entry.');

export const navigationSessionSchema = z
  .object({
    id: z.string().describe('Unique identifier of the active navigation session.'),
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
  .describe('Active browser navigation session owned by Navigation.');

export const navigationSyncStateSchema = z.object({
  pendingAssistantInference: z.boolean(),
  revision: z.number().int(),
  reason: z.string().nullable(),
  updatedAt: z.number(),
});

export const navigationSessionHydratePayloadSchema = z
  .object({
    sessionKey: z.string().optional(),
    syncKey: z.string().optional(),
  })
  .optional();

export const navigationSessionRecordVisitPayloadSchema = z.object({
  sessionKey: z.string().optional(),
  syncKey: z.string().optional(),
  tabId: z.number().int().nullable().optional(),
  windowId: z.number().int().nullable().optional(),
  url: z.string().min(1),
  title: z.string(),
  query: z.string().nullable().optional(),
  context: z.string(),
  pendingAssistantInference: z.boolean().optional(),
  syncReason: z.string().nullable().optional(),
});

export const navigationSessionUpdateActiveRefPayloadSchema = z.object({
  sessionKey: z.string().optional(),
  currentTabId: z.number().int().nullable().optional(),
  currentWindowId: z.number().int().nullable().optional(),
  reason: z.string().optional(),
});

export const navigationSessionSetSyncPayloadSchema = z.object({
  syncKey: z.string().optional(),
  pendingAssistantInference: z.boolean(),
  reason: z.string().nullable().optional(),
});

export const navigationSessionGetHistoryPayloadSchema = z
  .object({
    requestId: z.string().optional(),
    limit: z.number().int().positive().max(100).optional(),
  })
  .optional();

export const navigationSessionClearPayloadSchema = z
  .object({
    sessionKey: z.string().optional(),
    syncKey: z.string().optional(),
    preserveHistory: z.boolean().optional(),
  })
  .optional();

export const navigationSessionHydratedResultSchema = z.object({
  session: navigationSessionSchema,
  sync: navigationSyncStateSchema,
  timestamp: z.number(),
});

export const navigationSessionSavedResultSchema = z.object({
  session: navigationSessionSchema,
  sync: navigationSyncStateSchema,
  latestVisit: navigationHistoryEntrySchema.nullable(),
  reason: z.string(),
  timestamp: z.number(),
});

export const navigationSessionSyncResultSchema = z.object({
  sync: navigationSyncStateSchema,
  timestamp: z.number(),
});

export const navigationSessionHistoryResultSchema = z.object({
  requestId: z.string().optional(),
  sessionId: z.string(),
  currentTabId: z.number().int().nullable(),
  currentWindowId: z.number().int().nullable(),
  history: z.array(navigationHistoryEntrySchema),
  lastQuery: z.string().nullable(),
  timestamp: z.number(),
});

export const navigationSessionErrorSchema = z.object({
  operation: z.string(),
  message: z.string(),
  timestamp: z.number(),
});

export const navigationSessionQueuedStorageOpSchema = z.object({
  kind: z.enum(['get', 'set']),
  operation: z.enum(['hydrate', 'record-visit', 'update-active-ref', 'set-sync', 'clear']),
  storagePayload: z.record(z.string(), z.unknown()),
  savedResult: navigationSessionSavedResultSchema.nullable().optional(),
  syncResult: navigationSessionSyncResultSchema.nullable().optional(),
});

export const navigationSessionBodySchema = z.object({
  sessionKey: z.string(),
  syncKey: z.string(),
  session: navigationSessionSchema,
  sync: navigationSyncStateSchema,
  activeStorageOp: navigationSessionQueuedStorageOpSchema.nullable(),
  pendingStorageQueue: z.array(navigationSessionQueuedStorageOpSchema),
  storageGetEventId: z.number().int(),
  pendingStorageGetPayload: z.record(z.string(), z.unknown()).nullable(),
  storageSetEventId: z.number().int(),
  pendingStorageSetPayload: z.record(z.string(), z.unknown()).nullable(),
  hydratedEventId: z.number().int(),
  savedEventId: z.number().int(),
  syncEventId: z.number().int(),
  historyEventId: z.number().int(),
  errorEventId: z.number().int(),
  pendingHydratedResult: navigationSessionHydratedResultSchema.nullable(),
  pendingSavedResult: navigationSessionSavedResultSchema.nullable(),
  pendingSyncResult: navigationSessionSyncResultSchema.nullable(),
  pendingHistoryResult: navigationSessionHistoryResultSchema.nullable(),
  lastError: navigationSessionErrorSchema.nullable(),
});

export function createEmptyNavigationSession(
  id: string = `nav_${Date.now()}`,
): z.infer<typeof navigationSessionSchema> {
  return {
    id,
    currentTabId: null,
    currentWindowId: null,
    history: [],
  };
}

export function createDefaultNavigationSyncState(): z.infer<typeof navigationSyncStateSchema> {
  return {
    pendingAssistantInference: false,
    revision: 0,
    reason: null,
    updatedAt: Date.now(),
  };
}

export function createDefaultNavigationSessionBody(): z.infer<typeof navigationSessionBodySchema> {
  return {
    sessionKey: NAVIGATION_SESSION_STORAGE_KEY,
    syncKey: NAVIGATION_SYNC_STORAGE_KEY,
    session: createEmptyNavigationSession(),
    sync: createDefaultNavigationSyncState(),
    activeStorageOp: null,
    pendingStorageQueue: [],
    storageGetEventId: 0,
    pendingStorageGetPayload: null,
    storageSetEventId: 0,
    pendingStorageSetPayload: null,
    hydratedEventId: 0,
    savedEventId: 0,
    syncEventId: 0,
    historyEventId: 0,
    errorEventId: 0,
    pendingHydratedResult: null,
    pendingSavedResult: null,
    pendingSyncResult: null,
    pendingHistoryResult: null,
    lastError: null,
  };
}

export function normalizeNavigationSession(
  raw: unknown,
): z.infer<typeof navigationSessionSchema> {
  const parsed = navigationSessionSchema.safeParse(raw);
  let normalized = createEmptyNavigationSession();

  if (parsed.success) {
    normalized = {
      ...parsed.data,
      history: parsed.data.history.slice(-MAX_NAVIGATION_HISTORY_ENTRIES),
    };
  }

  return normalized;
}

export function normalizeNavigationSyncState(
  raw: unknown,
): z.infer<typeof navigationSyncStateSchema> {
  const parsed = navigationSyncStateSchema.safeParse(raw);
  return parsed.success ? parsed.data : createDefaultNavigationSyncState();
}

export function appendOrUpdateNavigationVisit(
  session: z.infer<typeof navigationSessionSchema>,
  payload: z.infer<typeof navigationSessionRecordVisitPayloadSchema>,
): {
  session: z.infer<typeof navigationSessionSchema>;
  entry: z.infer<typeof navigationHistoryEntrySchema>;
} {
  const cleanUrl = payload.url.trim();
  const cleanTitle = payload.title.trim() || cleanUrl;
  const cleanQuery =
    typeof payload.query === 'string' && payload.query.trim().length > 0
      ? payload.query.trim()
      : null;
  const cleanContext = payload.context.trim() || 'Browser page visit';
  const nextHistory = session.history.map((item) => ({ ...item }));
  const lastIndex = nextHistory.length - 1;
  const lastEntry = lastIndex >= 0 ? nextHistory[lastIndex] : null;
  let finalEntry: z.infer<typeof navigationHistoryEntrySchema> = {
    url: cleanUrl,
    title: cleanTitle,
    query: cleanQuery,
    context: cleanContext,
  };

  if (lastEntry && lastEntry.url === cleanUrl) {
    finalEntry = {
      url: cleanUrl,
      title: cleanTitle !== cleanUrl ? cleanTitle : lastEntry.title,
      query: cleanQuery ?? lastEntry.query,
      context:
        cleanContext !== 'Browser page visit' && cleanContext.length > 0
          ? cleanContext
          : lastEntry.context,
    };
    nextHistory[lastIndex] = finalEntry;
  } else {
    nextHistory.push(finalEntry);
  }

  const trimmedHistory = nextHistory.slice(-MAX_NAVIGATION_HISTORY_ENTRIES);
  const nextSession: z.infer<typeof navigationSessionSchema> = {
    id: session.id,
    currentTabId:
      payload.tabId !== undefined ? payload.tabId : session.currentTabId,
    currentWindowId:
      payload.windowId !== undefined ? payload.windowId : session.currentWindowId,
    history: trimmedHistory,
  };

  return {
    session: nextSession,
    entry: finalEntry,
  };
}

export function getLatestSearchQuery(
  session: z.infer<typeof navigationSessionSchema>,
): string | null {
  let latest: string | null = null;
  for (let i = session.history.length - 1; i >= 0; i--) {
    const candidate = session.history[i]?.query?.trim();
    if (candidate) {
      latest = candidate;
      break;
    }
  }
  return latest;
}

export function formatCompactNavigationSessionForPrompt(
  session: z.infer<typeof navigationSessionSchema>,
  maxEntries: number = MAX_PROMPT_HISTORY_ENTRIES,
): z.infer<typeof navigationSessionSchema> {
  return {
    id: session.id,
    currentTabId: session.currentTabId,
    currentWindowId: session.currentWindowId,
    history: session.history.slice(-maxEntries),
  };
}
