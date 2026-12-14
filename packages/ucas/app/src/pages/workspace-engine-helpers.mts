import { SignalType as CacheSignalType } from '@nhiko/capability-cache/constants';
import { SignalType as IndexedDbSignalType } from '@nhiko/capability-indexed-db/constants';
import { TELEMETRY_LOG_CLEARED_AT_STORAGE_KEY } from '@nhiko/capability-telemetry/constants';
import { collectPlainTelemetryLogs } from '@nhiko/capability-telemetry/log-buffer';
import type {
  WorkspaceStorageAction,
  WorkspaceTab,
  WorkspaceUtilityAction,
} from '@nhiko/uca-workspace/types';
import {
  SUPPORTED_LANGUAGES,
  type SupportedLanguage,
  WORKSPACE_EMBEDDINGS_DB_NAME,
  WORKSPACE_EMBEDDINGS_STORES,
  WORKSPACE_ENGINE_TOAST_BY_LANGUAGE,
  WORKSPACE_MODELS_CACHE_NAME,
} from '../constants.mjs';
import type {
  WorkspaceAppBody,
  WorkspaceEnginesStatus,
  WorkspacePendingLogsDownloadRequest,
} from '../types.mjs';
import {
  WORKSPACE_DEFAULT_LANGUAGE,
  buildClearedWorkspacePendingSlotsPatch,
  buildPendingWorkspaceViewRender,
  extractStorageEntriesFromGot,
  isPlainRecord,
  resolveWorkspaceLanguage,
  resolveWorkspaceTab,
} from './workspace-helpers.mjs';

function resolveSupportedWorkspaceLanguage(language?: string): SupportedLanguage {
  let resolved: SupportedLanguage = WORKSPACE_DEFAULT_LANGUAGE;
  if (language && (SUPPORTED_LANGUAGES as readonly string[]).includes(language)) {
    resolved = language as SupportedLanguage;
  }
  return resolved;
}

type WorkspaceEngineToastKey = keyof (typeof WORKSPACE_ENGINE_TOAST_BY_LANGUAGE)[SupportedLanguage];

export function resolveWorkspaceEngineToast(
  language: string | undefined,
  key: WorkspaceEngineToastKey,
): string {
  const lang = resolveSupportedWorkspaceLanguage(language);
  const messages = WORKSPACE_ENGINE_TOAST_BY_LANGUAGE[lang];
  return messages[key];
}

function resolveUtilityToastMessage(
  toastMessage: string | null | undefined,
  language: string,
  fallbackKey: WorkspaceEngineToastKey,
): string {
  let resolved = resolveWorkspaceEngineToast(language, fallbackKey);
  if (typeof toastMessage === 'string' && toastMessage.trim().length > 0) {
    resolved = toastMessage.trim();
  }
  return resolved;
}

function extractLastPathSegment(rawUrl: string): string {
  const withoutHash = rawUrl.split('#')[0] ?? rawUrl;
  const withoutQuery = withoutHash.split('?')[0] ?? withoutHash;
  const trimmed = withoutQuery.replace(/\/+$/, '');
  const segments = trimmed.split('/');
  const lastSegment = segments[segments.length - 1] ?? '';
  let result = rawUrl;
  if (lastSegment.length > 0) {
    result = lastSegment;
  }
  return result;
}

export function formatCacheModelNames(keys: string[]): string[] {
  const seen = new Set<string>();
  const names: string[] = [];
  for (const key of keys) {
    const basename = extractLastPathSegment(key);
    if (basename.length > 0 && !seen.has(basename)) {
      seen.add(basename);
      names.push(basename);
    }
  }
  return names;
}

function safeDecodeSegment(segment: string): string {
  let decoded = segment;
  try {
    decoded = decodeURIComponent(segment);
  } catch {
    decoded = segment;
  }
  return decoded;
}

function resolveHashMode(normalized: string): 'query' | 'path' | 'single' | 'empty' {
  let mode: 'query' | 'path' | 'single' | 'empty' = 'empty';
  if (normalized.includes('=')) {
    mode = 'query';
  }
  if (mode === 'empty' && normalized.includes('/')) {
    mode = 'path';
  }
  if (mode === 'empty' && normalized.length > 0) {
    mode = 'single';
  }
  return mode;
}

function parseHashSegments(normalized: string): { rawTab?: string; rawPropertyId?: string } {
  const mode = resolveHashMode(normalized);
  let rawTab: string | undefined;
  let rawPropertyId: string | undefined;

  switch (mode) {
    case 'query': {
      const params = new URLSearchParams(normalized);
      rawTab = params.get('tab') ?? undefined;
      rawPropertyId = params.get('property') ?? params.get('propertyId') ?? undefined;
      break;
    }
    case 'path': {
      const slashIndex = normalized.indexOf('/');
      const head = normalized.slice(0, slashIndex);
      const tail = normalized.slice(slashIndex + 1);
      rawTab = head.length > 0 ? head : undefined;
      rawPropertyId = tail.length > 0 ? safeDecodeSegment(tail) : undefined;
      break;
    }
    case 'single': {
      rawTab = normalized;
      break;
    }
    default: {
      break;
    }
  }

  return { rawTab, rawPropertyId };
}

export function parseLocationHash(rawHash: string): {
  tab?: WorkspaceTab;
  propertyId?: string;
} {
  const normalized = rawHash.replace(/^#/, '').replace(/^\?/, '').trim();
  const segments = parseHashSegments(normalized);
  const tab = resolveWorkspaceTab(segments.rawTab);
  const propertyId =
    segments.rawPropertyId && segments.rawPropertyId.trim().length > 0
      ? segments.rawPropertyId.trim()
      : undefined;
  return {
    ...(tab ? { tab } : {}),
    ...(propertyId ? { propertyId } : {}),
  };
}

function buildBaseEnginesStatus(
  prev: WorkspaceEnginesStatus | undefined,
  timestamp: number,
): WorkspaceEnginesStatus {
  return {
    indexedDbExists: prev?.indexedDbExists ?? false,
    pagesCount: prev?.pagesCount ?? 0,
    memoriesCount: prev?.memoriesCount ?? 0,
    cacheModelsCount: prev?.cacheModelsCount ?? 0,
    cacheModelNames: prev?.cacheModelNames ?? [],
    sessionKeysCount: prev?.sessionKeysCount ?? 0,
    sessionBytes: prev?.sessionBytes ?? 0,
    logsCount: prev?.logsCount ?? 0,
    inspectedAt: timestamp,
  };
}

function readClearedAtFromEntries(entries: Record<string, unknown> | undefined): number {
  const rawClearedAt = entries?.[TELEMETRY_LOG_CLEARED_AT_STORAGE_KEY];
  let clearedAt = 0;
  if (typeof rawClearedAt === 'number' && Number.isFinite(rawClearedAt)) {
    clearedAt = rawClearedAt;
  }
  return clearedAt;
}

function buildLogsDownloadPatch(
  req: WorkspacePendingLogsDownloadRequest,
  logsCount: number,
  logsText: string,
  language: string,
  now: number,
): Partial<WorkspaceAppBody> {
  let downloadPatch: Partial<WorkspaceAppBody>;
  if (logsCount > 0) {
    const downloadToast = resolveUtilityToastMessage(
      req.toastMessage,
      language,
      'logsDownloaded',
    );
    downloadPatch = {
      pendingLogsDownloadRequest: null,
      pendingBrowserDownloadFile: {
        filename: req.filename,
        content: logsText,
        mimeType: 'text/plain;charset=utf-8',
        requestId: `download_logs_${now}`,
        timestamp: now,
      },
      pendingDownloadToastMessage: downloadToast,
    };
  } else {
    const noLogsMessage = resolveWorkspaceEngineToast(language, 'noLogs');
    downloadPatch = {
      pendingLogsDownloadRequest: null,
      pendingToastShow: {
        message: noLogsMessage,
        timestamp: now,
      },
    };
  }
  return downloadPatch;
}

function buildSessionStorageGotPatch(
  entries: Record<string, unknown>,
  body: WorkspaceAppBody | undefined,
  now: number,
): Partial<WorkspaceAppBody> {
  const sessionKeysCount = Object.keys(entries).length;
  const serialized = JSON.stringify(entries);
  const sessionBytes = serialized.length;
  const clearedAt = readClearedAtFromEntries(body?.storageEntries);
  const logsSnapshot = collectPlainTelemetryLogs(entries, clearedAt);
  const baseStatus = buildBaseEnginesStatus(body?.enginesStatus, now);
  const enginesStatus: WorkspaceEnginesStatus = {
    ...baseStatus,
    sessionKeysCount,
    sessionBytes,
    logsCount: logsSnapshot.count,
    inspectedAt: now,
  };
  const language = body?.language || resolveWorkspaceLanguage(body?.storageEntries);
  const cleared = buildClearedWorkspacePendingSlotsPatch();
  const downloadPatch = body?.pendingLogsDownloadRequest
    ? buildLogsDownloadPatch(
        body.pendingLogsDownloadRequest,
        logsSnapshot.count,
        logsSnapshot.text,
        language,
        now,
      )
    : {};
  const pendingViewRender = buildPendingWorkspaceViewRender(
    body?.storageEntries ?? {},
    body?.bookmarksState,
    enginesStatus,
    body?.initialTab,
    body?.initialPropertyId,
    language,
    now,
  );
  return {
    ...cleared,
    ...downloadPatch,
    enginesStatus,
    pendingViewRender,
  };
}

function buildLocalStorageGotPatch(
  entries: Record<string, unknown>,
  body: WorkspaceAppBody | undefined,
  now: number,
): Partial<WorkspaceAppBody> {
  const language = resolveWorkspaceLanguage(entries);
  const cleared = buildClearedWorkspacePendingSlotsPatch();
  const pendingViewRender = buildPendingWorkspaceViewRender(
    entries,
    body?.bookmarksState,
    body?.enginesStatus,
    body?.initialTab,
    body?.initialPropertyId,
    language,
    now,
  );
  const rawClearedAt = entries[TELEMETRY_LOG_CLEARED_AT_STORAGE_KEY];
  const needsSessionRecompute =
    !body?.storageEntries && typeof rawClearedAt === 'number' && Number.isFinite(rawClearedAt);
  return {
    ...cleared,
    language,
    storageEntries: entries,
    pendingViewRender,
    ...(needsSessionRecompute
      ? { pendingSessionStorageGet: { all: true, area: 'session', timestamp: now } }
      : {}),
  };
}

export function buildWorkspaceStorageGotPatch(
  rawPayload: unknown,
  body: WorkspaceAppBody | undefined,
): Partial<WorkspaceAppBody> | null {
  const entries = extractStorageEntriesFromGot(rawPayload);
  const payload = isPlainRecord(rawPayload) ? rawPayload : null;
  const area = payload?.area === 'session' ? 'session' : 'local';
  const now = Date.now();
  let patch: Partial<WorkspaceAppBody> | null = null;
  if (entries && area === 'session') {
    patch = buildSessionStorageGotPatch(entries, body, now);
  } else if (entries) {
    patch = buildLocalStorageGotPatch(entries, body, now);
  }
  return patch;
}

export function buildWorkspaceIndexedDbInspectedPatch(
  rawPayload: { exists: boolean; storeCounts: Record<string, number>; timestamp: number },
  body: WorkspaceAppBody | undefined,
): Partial<WorkspaceAppBody> {
  const now = Date.now();
  const baseStatus = buildBaseEnginesStatus(body?.enginesStatus, rawPayload.timestamp);
  const enginesStatus: WorkspaceEnginesStatus = {
    ...baseStatus,
    indexedDbExists: rawPayload.exists,
    pagesCount: rawPayload.storeCounts.pages ?? 0,
    memoriesCount: rawPayload.storeCounts.memories ?? 0,
    inspectedAt: rawPayload.timestamp,
  };
  const language = body?.language || resolveWorkspaceLanguage(body?.storageEntries);
  const cleared = buildClearedWorkspacePendingSlotsPatch();
  const pendingViewRender = buildPendingWorkspaceViewRender(
    body?.storageEntries ?? {},
    body?.bookmarksState,
    enginesStatus,
    body?.initialTab,
    body?.initialPropertyId,
    language,
    now,
  );
  return {
    ...cleared,
    enginesStatus,
    pendingViewRender,
  };
}

export function buildWorkspaceCacheInspectedPatch(
  rawPayload: { count: number; keys: string[]; timestamp: number },
  body: WorkspaceAppBody | undefined,
): Partial<WorkspaceAppBody> {
  const now = Date.now();
  const cacheModelNames = formatCacheModelNames(rawPayload.keys);
  const baseStatus = buildBaseEnginesStatus(body?.enginesStatus, rawPayload.timestamp);
  const enginesStatus: WorkspaceEnginesStatus = {
    ...baseStatus,
    cacheModelsCount: rawPayload.count,
    cacheModelNames,
    inspectedAt: rawPayload.timestamp,
  };
  const language = body?.language || resolveWorkspaceLanguage(body?.storageEntries);
  const cleared = buildClearedWorkspacePendingSlotsPatch();
  const pendingViewRender = buildPendingWorkspaceViewRender(
    body?.storageEntries ?? {},
    body?.bookmarksState,
    enginesStatus,
    body?.initialTab,
    body?.initialPropertyId,
    language,
    now,
  );
  return {
    ...cleared,
    enginesStatus,
    pendingViewRender,
  };
}

export function buildWorkspaceIndexedDbDeletedPatch(
  rawPayload: { deleted: boolean; blocked?: boolean },
  body: WorkspaceAppBody | undefined,
): Partial<WorkspaceAppBody> {
  const now = Date.now();
  const language = body?.language || resolveWorkspaceLanguage(body?.storageEntries);
  const cleared = buildClearedWorkspacePendingSlotsPatch();
  let toastMessage: string | undefined;
  if (rawPayload.deleted) {
    toastMessage = resolveWorkspaceEngineToast(language, 'indexedDbDeleted');
  } else if (rawPayload.blocked) {
    toastMessage = resolveWorkspaceEngineToast(language, 'indexedDbBlocked');
  }
  return {
    ...cleared,
    pendingIndexedDbCommand: {
      signal: IndexedDbSignalType.INSPECT,
      payload: {
        dbName: WORKSPACE_EMBEDDINGS_DB_NAME,
        storeNames: [...WORKSPACE_EMBEDDINGS_STORES],
      },
      timestamp: now,
    },
    ...(toastMessage ? { pendingToastShow: { message: toastMessage, timestamp: now } } : {}),
  };
}

export function buildWorkspaceCacheDeletedPatch(
  rawPayload: { deleted: boolean },
  body: WorkspaceAppBody | undefined,
): Partial<WorkspaceAppBody> {
  const now = Date.now();
  const language = body?.language || resolveWorkspaceLanguage(body?.storageEntries);
  const cleared = buildClearedWorkspacePendingSlotsPatch();
  const toastMessage = rawPayload.deleted
    ? resolveWorkspaceEngineToast(language, 'cacheDeleted')
    : undefined;
  return {
    ...cleared,
    pendingCacheCommand: {
      signal: CacheSignalType.INSPECT,
      payload: {
        cacheName: WORKSPACE_MODELS_CACHE_NAME,
      },
      timestamp: now,
    },
    ...(toastMessage ? { pendingToastShow: { message: toastMessage, timestamp: now } } : {}),
  };
}

export function buildWorkspaceHashChangedPatch(rawHash: string): Partial<WorkspaceAppBody> {
  const parsedHash = parseLocationHash(rawHash);
  const cleared = buildClearedWorkspacePendingSlotsPatch();
  return {
    ...cleared,
    ...(parsedHash.tab ? { initialTab: parsedHash.tab } : {}),
    initialPropertyId: parsedHash.propertyId ?? null,
    pendingHashChanged: {
      ...(parsedHash.tab ? { tab: parsedHash.tab } : {}),
      ...(parsedHash.propertyId ? { propertyId: parsedHash.propertyId } : {}),
      timestamp: Date.now(),
    },
  };
}

export function buildWorkspaceStorageActionPatch(
  action: WorkspaceStorageAction,
  body: WorkspaceAppBody | undefined,
): Partial<WorkspaceAppBody> {
  const now = Date.now();
  const cleared = buildClearedWorkspacePendingSlotsPatch();
  let patch: Partial<WorkspaceAppBody> = cleared;

  switch (action.type) {
    case 'delete-key': {
      if (action.key) {
        patch = {
          ...cleared,
          pendingStorageRemove: { keys: [action.key], timestamp: now },
        };
      }
      break;
    }
    case 'wipe-all': {
      const clearBookmarks = Boolean(action.includeBookmarks && body?.bookmarksState?.granted);
      const language = body?.language || resolveWorkspaceLanguage(body?.storageEntries);
      patch = {
        ...cleared,
        pendingStorageClear: { timestamp: now },
        pendingSessionStorageGet: { all: true, area: 'session', timestamp: now },
        pendingIndexedDbCommand: action.includeEmbeddings
          ? {
              signal: IndexedDbSignalType.DELETE,
              payload: { dbName: WORKSPACE_EMBEDDINGS_DB_NAME },
              timestamp: now,
            }
          : {
              signal: IndexedDbSignalType.INSPECT,
              payload: {
                dbName: WORKSPACE_EMBEDDINGS_DB_NAME,
                storeNames: [...WORKSPACE_EMBEDDINGS_STORES],
              },
              timestamp: now,
            },
        pendingCacheCommand: action.includeCacheModels
          ? {
              signal: CacheSignalType.DELETE,
              payload: { cacheName: WORKSPACE_MODELS_CACHE_NAME },
              timestamp: now,
            }
          : {
              signal: CacheSignalType.INSPECT,
              payload: { cacheName: WORKSPACE_MODELS_CACHE_NAME },
              timestamp: now,
            },
        ...(clearBookmarks
          ? {
              pendingBookmarksSync: {
                properties: [],
                pruneOrphans: true,
                language,
                timestamp: now,
              },
            }
          : {}),
      };
      break;
    }
  }

  return patch;
}

function buildClearLogsUtilityPatch(
  action: WorkspaceUtilityAction,
  body: WorkspaceAppBody | undefined,
  cleared: Partial<WorkspaceAppBody>,
  now: number,
): Partial<WorkspaceAppBody> {
  const nextStorageEntries: Record<string, unknown> = {
    ...(body?.storageEntries ?? {}),
    [TELEMETRY_LOG_CLEARED_AT_STORAGE_KEY]: now,
  };
  const baseStatus = buildBaseEnginesStatus(body?.enginesStatus, now);
  const enginesStatus: WorkspaceEnginesStatus = {
    ...baseStatus,
    logsCount: 0,
    inspectedAt: now,
  };
  const language = body?.language || resolveWorkspaceLanguage(nextStorageEntries);
  const toastMessage = resolveUtilityToastMessage(action.toastMessage, language, 'logsCleared');
  const pendingViewRender = buildPendingWorkspaceViewRender(
    nextStorageEntries,
    body?.bookmarksState,
    enginesStatus,
    body?.initialTab,
    body?.initialPropertyId,
    language,
    now,
  );
  return {
    ...cleared,
    storageEntries: nextStorageEntries,
    enginesStatus,
    pendingStorageSet: {
      entries: { [TELEMETRY_LOG_CLEARED_AT_STORAGE_KEY]: now },
      timestamp: now,
    },
    pendingSessionStorageGet: {
      all: true,
      area: 'session',
      timestamp: now,
    },
    pendingToastShow: {
      message: toastMessage,
      timestamp: now,
    },
    pendingViewRender,
  };
}

export function buildWorkspaceUtilityActionPatch(
  action: WorkspaceUtilityAction,
  body?: WorkspaceAppBody,
): Partial<WorkspaceAppBody> {
  const now = action.timestamp || Date.now();
  const cleared = buildClearedWorkspacePendingSlotsPatch();
  let patch: Partial<WorkspaceAppBody> = cleared;

  switch (action.type) {
    case 'copy-text': {
      if (typeof action.text === 'string') {
        patch = {
          ...cleared,
          pendingBrowserCopyText: {
            text: action.text,
            requestId: `copy_${now}`,
            timestamp: now,
          },
          pendingCopyToastMessage: action.toastMessage ?? null,
        };
      }
      break;
    }
    case 'download-json': {
      if (action.filename && typeof action.rawJson === 'string') {
        patch = {
          ...cleared,
          pendingBrowserDownloadFile: {
            filename: action.filename,
            content: action.rawJson,
            mimeType: 'application/json;charset=utf-8',
            requestId: `download_${now}`,
            timestamp: now,
          },
          pendingDownloadToastMessage: action.toastMessage ?? null,
        };
      }
      break;
    }
    case 'inspect-engines': {
      patch = {
        ...cleared,
        pendingIndexedDbCommand: {
          signal: IndexedDbSignalType.INSPECT,
          payload: {
            dbName: WORKSPACE_EMBEDDINGS_DB_NAME,
            storeNames: [...WORKSPACE_EMBEDDINGS_STORES],
          },
          timestamp: now,
        },
        pendingCacheCommand: {
          signal: CacheSignalType.INSPECT,
          payload: { cacheName: WORKSPACE_MODELS_CACHE_NAME },
          timestamp: now,
        },
        pendingSessionStorageGet: {
          all: true,
          area: 'session',
          timestamp: now,
        },
      };
      break;
    }
    case 'replace-hash': {
      if (action.hash) {
        patch = {
          ...cleared,
          pendingBrowserReplaceHash: {
            hash: action.hash,
            timestamp: now,
          },
        };
      }
      break;
    }
    case 'download-logs': {
      const trimmedFilename =
        typeof action.filename === 'string' ? action.filename.trim() : '';
      const filename = trimmedFilename.length > 0 ? trimmedFilename : 'logs.txt';
      patch = {
        ...cleared,
        pendingLogsDownloadRequest: {
          filename,
          toastMessage: action.toastMessage ?? null,
          timestamp: now,
        },
        pendingSessionStorageGet: {
          all: true,
          area: 'session',
          timestamp: now,
        },
      };
      break;
    }
    case 'clear-logs': {
      patch = buildClearLogsUtilityPatch(action, body, cleared, now);
      break;
    }
  }

  return patch;
}

export function buildWorkspaceBrowserTextCopiedPatch(
  copied: boolean,
  body: WorkspaceAppBody | undefined,
): Partial<WorkspaceAppBody> {
  const message =
    typeof body?.pendingCopyToastMessage === 'string' ? body.pendingCopyToastMessage.trim() : '';
  const cleared = buildClearedWorkspacePendingSlotsPatch();
  const shouldShowToast = copied && message.length > 0;
  return {
    ...cleared,
    pendingCopyToastMessage: null,
    ...(shouldShowToast ? { pendingToastShow: { message, timestamp: Date.now() } } : {}),
  };
}

export function buildWorkspaceBrowserFileDownloadedPatch(
  downloaded: boolean,
  body: WorkspaceAppBody | undefined,
): Partial<WorkspaceAppBody> {
  const message =
    typeof body?.pendingDownloadToastMessage === 'string'
      ? body.pendingDownloadToastMessage.trim()
      : '';
  const cleared = buildClearedWorkspacePendingSlotsPatch();
  const shouldShowToast = downloaded && message.length > 0;
  return {
    ...cleared,
    pendingDownloadToastMessage: null,
    ...(shouldShowToast ? { pendingToastShow: { message, timestamp: Date.now() } } : {}),
  };
}
