import {
  type Cooky,
  type Disposition,
  type Signal,
  Uca,
  onDispositionPresent,
} from '@christian-marino-alvarez/uca-core';
import {
  DataType as BookmarksDataType,
  SignalType as BookmarksSignalType,
} from '@nhiko/capability-bookmarks/constants';
import { PagesBookmarks } from '@nhiko/capability-bookmarks/pages';
import {
  changedPayloadSchema as bookmarksChangedPayloadSchema,
  checkPermissionPayloadSchema as bookmarksCheckPermissionPayloadSchema,
  errorPayloadSchema as bookmarksErrorPayloadSchema,
  listedPayloadSchema as bookmarksListedPayloadSchema,
  permissionPayloadSchema as bookmarksPermissionPayloadSchema,
  removedPayloadSchema as bookmarksRemovedPayloadSchema,
  requestPermissionPayloadSchema as bookmarksRequestPermissionPayloadSchema,
  syncPropertiesPayloadSchema as bookmarksSyncPropertiesPayloadSchema,
  syncedPayloadSchema as bookmarksSyncedPayloadSchema,
  upsertedPayloadSchema as bookmarksUpsertedPayloadSchema,
} from '@nhiko/capability-bookmarks/schema';
import {
  DataType as BrowserDataType,
  SignalType as BrowserSignalType,
} from '@nhiko/capability-browser/constants';
import { PagesBrowser } from '@nhiko/capability-browser/pages';
import {
  copyTextPayloadSchema as browserCopyTextPayloadSchema,
  downloadFilePayloadSchema as browserDownloadFilePayloadSchema,
  fileDownloadedPayloadSchema as browserFileDownloadedPayloadSchema,
  hashChangedPayloadSchema as browserHashChangedPayloadSchema,
  readHashPayloadSchema as browserReadHashPayloadSchema,
  replaceHashPayloadSchema as browserReplaceHashPayloadSchema,
  textCopiedPayloadSchema as browserTextCopiedPayloadSchema,
} from '@nhiko/capability-browser/schema';
import {
  DataType as CacheDataType,
  SignalType as CacheSignalType,
} from '@nhiko/capability-cache/constants';
import { PagesCache } from '@nhiko/capability-cache/pages';
import {
  deletePayloadSchema as cacheDeletePayloadSchema,
  deletedResultSchema as cacheDeletedResultSchema,
  errorResultSchema as cacheErrorResultSchema,
  inspectPayloadSchema as cacheInspectPayloadSchema,
  inspectedResultSchema as cacheInspectedResultSchema,
} from '@nhiko/capability-cache/schema';
import {
  DataType as IndexedDbDataType,
  SignalType as IndexedDbSignalType,
} from '@nhiko/capability-indexed-db/constants';
import { PagesIndexedDb } from '@nhiko/capability-indexed-db/pages';
import {
  deletePayloadSchema as indexedDbDeletePayloadSchema,
  deletedResultSchema as indexedDbDeletedResultSchema,
  errorResultSchema as indexedDbErrorResultSchema,
  inspectPayloadSchema as indexedDbInspectPayloadSchema,
  inspectedResultSchema as indexedDbInspectedResultSchema,
} from '@nhiko/capability-indexed-db/schema';
import {
  DataType as StorageDataType,
  SignalType as StorageSignalType,
} from '@nhiko/capability-storage/constants';
import { PageStorage } from '@nhiko/capability-storage/pages';
import {
  changedPayloadSchema as storageChangedPayloadSchema,
  clearPayloadSchema as storageClearPayloadSchema,
  clearedPayloadSchema as storageClearedPayloadSchema,
  errorPayloadSchema as storageErrorPayloadSchema,
  getPayloadSchema as storageGetPayloadSchema,
  gotPayloadSchema as storageGotPayloadSchema,
  removePayloadSchema as storageRemovePayloadSchema,
  removedPayloadSchema as storageRemovedPayloadSchema,
  setCompletedPayloadSchema as storageSetCompletedPayloadSchema,
  setPayloadSchema as storageSetPayloadSchema,
} from '@nhiko/capability-storage/schema';
import {
  DataType as WorkspaceDataType,
  SignalType as WorkspaceSignalType,
} from '@nhiko/uca-workspace/constants';
import { WorkspaceUca } from '@nhiko/uca-workspace/pages';
import {
  workspaceAppointmentActionSchema,
  workspaceBookmarksActionSchema,
  workspaceHashChangedPayloadSchema,
  workspaceHistoryActionSchema,
  workspaceProfileActionSchema,
  workspacePropertyActionSchema,
  workspaceRenderPayloadSchema,
  workspaceStorageActionSchema,
  workspaceToastShowPayloadSchema,
  workspaceUtilityActionSchema,
} from '@nhiko/uca-workspace/schema';
import {
  WORKSPACE_EMBEDDINGS_DB_NAME,
  WORKSPACE_EMBEDDINGS_STORES,
  WORKSPACE_MODELS_CACHE_NAME,
} from '../constants.mjs';
import type {
  WorkspaceAppBody,
  WorkspaceBookmarksState,
  WorkspacePendingBookmarksList,
  WorkspacePendingBookmarksRemove,
  WorkspacePendingBookmarksSync,
  WorkspacePendingBrowserCopyText,
  WorkspacePendingBrowserDownloadFile,
  WorkspacePendingBrowserReadHash,
  WorkspacePendingBrowserReplaceHash,
  WorkspacePendingCacheCommand,
  WorkspacePendingHashChanged,
  WorkspacePendingIndexedDbCommand,
  WorkspacePendingSessionStorageGet,
  WorkspacePendingStorageGet,
  WorkspacePendingStorageRemove,
  WorkspacePendingStorageSet,
  WorkspacePendingTimestamp,
  WorkspacePendingToastShow,
  WorkspacePendingViewRender,
} from '../types.mjs';
import {
  buildWorkspaceBrowserFileDownloadedPatch,
  buildWorkspaceBrowserTextCopiedPatch,
  buildWorkspaceCacheDeletedPatch,
  buildWorkspaceCacheInspectedPatch,
  buildWorkspaceHashChangedPatch,
  buildWorkspaceIndexedDbDeletedPatch,
  buildWorkspaceIndexedDbInspectedPatch,
  buildWorkspaceStorageActionPatch,
  buildWorkspaceStorageGotPatch,
  buildWorkspaceUtilityActionPatch,
} from './workspace-engine-helpers.mjs';
import {
  buildAppointmentMutationEntries,
  buildClearedWorkspacePendingSlotsPatch,
  buildHistoryMutationEntries,
  buildPendingWorkspaceViewRender,
  buildProfileMutationResult,
  buildPropertyMutationEntries,
  buildWorkspaceBookmarksActionPatch,
  buildWorkspaceBookmarksDatasetPatch,
  buildWorkspaceBookmarksStateRenderPatch,
  buildWorkspaceProfileActionPatch,
  resolveWorkspaceLanguage,
  resolveWorkspaceTab,
} from './workspace-helpers.mjs';

const WORKSPACE_APP_UCA_ID = 'NhikoWorkspace';
const WORKSPACE_APP_AIM =
  'Coordinate the full-tab Nhiko Workspace over PageStorage, PagesBookmarks, PagesIndexedDb, PagesCache, PagesBrowser, and WorkspaceUca.';

export class WorkspaceAppUca extends Uca<WorkspaceAppBody> {
  static readonly __ID__ = WORKSPACE_APP_UCA_ID;
  static readonly AIM = WORKSPACE_APP_AIM;

  static override disposition: Disposition<WorkspaceAppBody> = {
    aim: {
      description: WorkspaceAppUca.AIM,
      body: {} as WorkspaceAppBody,
    },
    reactTo: [
      StorageSignalType.GOT,
      StorageSignalType.SET_COMPLETED,
      StorageSignalType.REMOVED,
      StorageSignalType.CLEARED,
      StorageSignalType.CHANGED,
      StorageSignalType.ERROR,
      BookmarksSignalType.PERMISSION,
      BookmarksSignalType.LISTED,
      BookmarksSignalType.SYNCED,
      BookmarksSignalType.UPSERTED,
      BookmarksSignalType.REMOVED,
      BookmarksSignalType.CHANGED,
      BookmarksSignalType.ERROR,
      IndexedDbSignalType.INSPECTED,
      IndexedDbSignalType.DELETED,
      IndexedDbSignalType.ERROR,
      CacheSignalType.INSPECTED,
      CacheSignalType.DELETED,
      CacheSignalType.ERROR,
      BrowserSignalType.HASH_CHANGED,
      BrowserSignalType.TEXT_COPIED,
      BrowserSignalType.FILE_DOWNLOADED,
      WorkspaceSignalType.PROPERTY_ACTION,
      WorkspaceSignalType.APPOINTMENT_ACTION,
      WorkspaceSignalType.HISTORY_ACTION,
      WorkspaceSignalType.PROFILE_ACTION,
      WorkspaceSignalType.STORAGE_ACTION,
      WorkspaceSignalType.BOOKMARKS_ACTION,
      WorkspaceSignalType.UTILITY_ACTION,
    ],
    inputs: [
      {
        signal: StorageSignalType.GOT,
        type: StorageDataType.GOT,
        schema: storageGotPayloadSchema,
        description: 'Hydrate local workspace snapshot or session storage telemetry from PageStorage',
        handler: WorkspaceAppUca.prototype.handleStorageGot,
      },
      {
        signal: StorageSignalType.SET_COMPLETED,
        type: StorageDataType.SET_COMPLETED,
        schema: storageSetCompletedPayloadSchema,
        description: 'Refresh workspace snapshot after storage write completes',
        handler: WorkspaceAppUca.prototype.handleStorageMutated,
      },
      {
        signal: StorageSignalType.REMOVED,
        type: StorageDataType.REMOVED,
        schema: storageRemovedPayloadSchema,
        description: 'Refresh workspace snapshot after storage key removal',
        handler: WorkspaceAppUca.prototype.handleStorageMutated,
      },
      {
        signal: StorageSignalType.CLEARED,
        type: StorageDataType.CLEARED,
        schema: storageClearedPayloadSchema,
        description: 'Refresh workspace snapshot after storage clear',
        handler: WorkspaceAppUca.prototype.handleStorageMutated,
      },
      {
        signal: StorageSignalType.CHANGED,
        type: StorageDataType.CHANGED,
        schema: storageChangedPayloadSchema,
        description: 'Refresh workspace snapshot when local storage changes externally',
        handler: WorkspaceAppUca.prototype.handleStorageChanged,
      },
      {
        signal: StorageSignalType.ERROR,
        type: StorageDataType.ERROR,
        schema: storageErrorPayloadSchema,
        description: 'Clear pending storage slots on storage error',
        handler: WorkspaceAppUca.prototype.handleClearPendingError,
      },
      {
        signal: BookmarksSignalType.PERMISSION,
        type: BookmarksDataType.PERMISSION,
        schema: bookmarksPermissionPayloadSchema,
        description: 'Update bookmarks permission state and list folder items when granted',
        handler: WorkspaceAppUca.prototype.handleBookmarksPermission,
      },
      {
        signal: BookmarksSignalType.LISTED,
        type: BookmarksDataType.LISTED,
        schema: bookmarksListedPayloadSchema,
        description: 'Update workspace bookmarks state after listing',
        handler: WorkspaceAppUca.prototype.handleBookmarksDataset,
      },
      {
        signal: BookmarksSignalType.SYNCED,
        type: BookmarksDataType.SYNCED,
        schema: bookmarksSyncedPayloadSchema,
        description: 'Update workspace bookmarks state after synchronization',
        handler: WorkspaceAppUca.prototype.handleBookmarksDataset,
      },
      {
        signal: BookmarksSignalType.UPSERTED,
        type: BookmarksDataType.UPSERTED,
        schema: bookmarksUpsertedPayloadSchema,
        description: 'Update workspace bookmarks state after single bookmark upsert',
        handler: WorkspaceAppUca.prototype.handleBookmarksUpserted,
      },
      {
        signal: BookmarksSignalType.REMOVED,
        type: BookmarksDataType.REMOVED,
        schema: bookmarksRemovedPayloadSchema,
        description: 'Update workspace bookmarks state after bookmark removal',
        handler: WorkspaceAppUca.prototype.handleBookmarksRemoved,
      },
      {
        signal: BookmarksSignalType.CHANGED,
        type: BookmarksDataType.CHANGED,
        schema: bookmarksChangedPayloadSchema,
        description: 'Refresh workspace bookmarks list on bookmark changes',
        handler: WorkspaceAppUca.prototype.handleBookmarksChanged,
      },
      {
        signal: BookmarksSignalType.ERROR,
        type: BookmarksDataType.ERROR,
        schema: bookmarksErrorPayloadSchema,
        description: 'Clear pending bookmark slots on bookmark error',
        handler: WorkspaceAppUca.prototype.handleClearPendingError,
      },
      {
        signal: IndexedDbSignalType.INSPECTED,
        type: IndexedDbDataType.INSPECTED_RESULT,
        schema: indexedDbInspectedResultSchema,
        description: 'Update workspace IndexedDB inspection telemetry and re-render view',
        handler: WorkspaceAppUca.prototype.handleIndexedDbInspected,
      },
      {
        signal: IndexedDbSignalType.DELETED,
        type: IndexedDbDataType.DELETED_RESULT,
        schema: indexedDbDeletedResultSchema,
        description: 'Re-inspect IndexedDB and show deletion toast after delete completes',
        handler: WorkspaceAppUca.prototype.handleIndexedDbDeleted,
      },
      {
        signal: IndexedDbSignalType.ERROR,
        type: IndexedDbDataType.ERROR_RESULT,
        schema: indexedDbErrorResultSchema,
        description: 'Clear pending slots on IndexedDB error',
        handler: WorkspaceAppUca.prototype.handleClearPendingError,
      },
      {
        signal: CacheSignalType.INSPECTED,
        type: CacheDataType.INSPECTED_RESULT,
        schema: cacheInspectedResultSchema,
        description: 'Update workspace Cache API inspection telemetry and re-render view',
        handler: WorkspaceAppUca.prototype.handleCacheInspected,
      },
      {
        signal: CacheSignalType.DELETED,
        type: CacheDataType.DELETED_RESULT,
        schema: cacheDeletedResultSchema,
        description: 'Re-inspect Cache API and show deletion toast after delete completes',
        handler: WorkspaceAppUca.prototype.handleCacheDeleted,
      },
      {
        signal: CacheSignalType.ERROR,
        type: CacheDataType.ERROR_RESULT,
        schema: cacheErrorResultSchema,
        description: 'Clear pending slots on Cache API error',
        handler: WorkspaceAppUca.prototype.handleClearPendingError,
      },
      {
        signal: BrowserSignalType.HASH_CHANGED,
        type: BrowserDataType.HASH_CHANGED_PAYLOAD,
        schema: browserHashChangedPayloadSchema,
        description: 'Parse URL hash route changes and forward to WorkspaceUca',
        handler: WorkspaceAppUca.prototype.handleBrowserHashChanged,
      },
      {
        signal: BrowserSignalType.TEXT_COPIED,
        type: BrowserDataType.TEXT_COPIED_PAYLOAD,
        schema: browserTextCopiedPayloadSchema,
        description: 'Show workspace toast when clipboard copy finishes',
        handler: WorkspaceAppUca.prototype.handleBrowserTextCopied,
      },
      {
        signal: BrowserSignalType.FILE_DOWNLOADED,
        type: BrowserDataType.FILE_DOWNLOADED_PAYLOAD,
        schema: browserFileDownloadedPayloadSchema,
        description: 'Show workspace toast when file download finishes',
        handler: WorkspaceAppUca.prototype.handleBrowserFileDownloaded,
      },
      {
        signal: WorkspaceSignalType.PROPERTY_ACTION,
        type: WorkspaceDataType.PROPERTY_ACTION_RESULT,
        schema: workspacePropertyActionSchema,
        description: 'Apply property rating, note, or removal mutations',
        handler: WorkspaceAppUca.prototype.handlePropertyAction,
      },
      {
        signal: WorkspaceSignalType.APPOINTMENT_ACTION,
        type: WorkspaceDataType.APPOINTMENT_ACTION_RESULT,
        schema: workspaceAppointmentActionSchema,
        description: 'Apply appointment create, completion toggle, or delete mutations',
        handler: WorkspaceAppUca.prototype.handleAppointmentAction,
      },
      {
        signal: WorkspaceSignalType.HISTORY_ACTION,
        type: WorkspaceDataType.HISTORY_ACTION_RESULT,
        schema: workspaceHistoryActionSchema,
        description: 'Apply navigation history entry deletion or full clear',
        handler: WorkspaceAppUca.prototype.handleHistoryAction,
      },
      {
        signal: WorkspaceSignalType.PROFILE_ACTION,
        type: WorkspaceDataType.PROFILE_ACTION_RESULT,
        schema: workspaceProfileActionSchema,
        description: 'Apply profile name or requirement updates',
        handler: WorkspaceAppUca.prototype.handleProfileAction,
      },
      {
        signal: WorkspaceSignalType.STORAGE_ACTION,
        type: WorkspaceDataType.STORAGE_ACTION_RESULT,
        schema: workspaceStorageActionSchema,
        description: 'Apply storage key deletion or full workspace data wipe',
        handler: WorkspaceAppUca.prototype.handleStorageAction,
      },
      {
        signal: WorkspaceSignalType.BOOKMARKS_ACTION,
        type: WorkspaceDataType.BOOKMARKS_ACTION_RESULT,
        schema: workspaceBookmarksActionSchema,
        description: 'Handle bookmarks permission request or property synchronization',
        handler: WorkspaceAppUca.prototype.handleBookmarksAction,
      },
      {
        signal: WorkspaceSignalType.UTILITY_ACTION,
        type: WorkspaceDataType.UTILITY_ACTION_RESULT,
        schema: workspaceUtilityActionSchema,
        description: 'Delegate clipboard, download, engine inspect, and hash utilities',
        handler: WorkspaceAppUca.prototype.handleUtilityAction,
      },
    ],
    outputs: [
      {
        signal: StorageSignalType.GET,
        type: StorageDataType.GET,
        schema: storageGetPayloadSchema,
        description: 'Read local or session storage entries from PageStorage',
      },
      {
        signal: StorageSignalType.SET,
        type: StorageDataType.SET,
        schema: storageSetPayloadSchema,
        description: 'Persist updated collection records via PageStorage',
      },
      {
        signal: StorageSignalType.REMOVE,
        type: StorageDataType.REMOVE,
        schema: storageRemovePayloadSchema,
        description: 'Remove specified local storage keys via PageStorage',
      },
      {
        signal: StorageSignalType.CLEAR,
        type: StorageDataType.CLEAR,
        schema: storageClearPayloadSchema,
        description: 'Clear all local storage keys via PageStorage',
      },
      {
        signal: BookmarksSignalType.CHECK_PERMISSION,
        type: BookmarksDataType.CHECK_PERMISSION,
        schema: bookmarksCheckPermissionPayloadSchema,
        description: 'Check Chrome bookmarks optional permission state',
      },
      {
        signal: BookmarksSignalType.REQUEST_PERMISSION,
        type: BookmarksDataType.REQUEST_PERMISSION,
        schema: bookmarksRequestPermissionPayloadSchema,
        description: 'Request optional bookmarks permission in Extension Page context',
      },
      {
        signal: BookmarksSignalType.LIST,
        type: BookmarksDataType.LIST,
        description: 'List synchronized property bookmarks from dedicated Nhiko folder',
      },
      {
        signal: BookmarksSignalType.SYNC_PROPERTIES,
        type: BookmarksDataType.SYNC_PROPERTIES,
        schema: bookmarksSyncPropertiesPayloadSchema,
        description: 'Synchronize saved properties with Chrome Bookmarks',
      },
      {
        signal: BookmarksSignalType.REMOVE,
        type: BookmarksDataType.REMOVE,
        description: 'Remove a property bookmark from the dedicated Nhiko folder',
      },
      {
        signal: IndexedDbSignalType.INSPECT,
        type: IndexedDbDataType.INSPECT_PAYLOAD,
        schema: indexedDbInspectPayloadSchema,
        description: 'Inspect Nhiko embeddings IndexedDB without creating an empty database',
      },
      {
        signal: IndexedDbSignalType.DELETE,
        type: IndexedDbDataType.DELETE_PAYLOAD,
        schema: indexedDbDeletePayloadSchema,
        description: 'Delete Nhiko embeddings IndexedDB',
      },
      {
        signal: CacheSignalType.INSPECT,
        type: CacheDataType.INSPECT_PAYLOAD,
        schema: cacheInspectPayloadSchema,
        description: 'Inspect Nhiko models Cache API bucket without creating an empty cache',
      },
      {
        signal: CacheSignalType.DELETE,
        type: CacheDataType.DELETE_PAYLOAD,
        schema: cacheDeletePayloadSchema,
        description: 'Delete Nhiko models Cache API bucket',
      },
      {
        signal: BrowserSignalType.READ_HASH,
        type: BrowserDataType.READ_HASH_PAYLOAD,
        schema: browserReadHashPayloadSchema,
        description: 'Read initial location hash route via PagesBrowser',
      },
      {
        signal: BrowserSignalType.REPLACE_HASH,
        type: BrowserDataType.REPLACE_HASH_PAYLOAD,
        schema: browserReplaceHashPayloadSchema,
        description: 'Update location hash route via PagesBrowser',
      },
      {
        signal: BrowserSignalType.COPY_TEXT,
        type: BrowserDataType.COPY_TEXT_PAYLOAD,
        schema: browserCopyTextPayloadSchema,
        description: 'Copy text to browser clipboard via PagesBrowser',
      },
      {
        signal: BrowserSignalType.DOWNLOAD_FILE,
        type: BrowserDataType.DOWNLOAD_FILE_PAYLOAD,
        schema: browserDownloadFilePayloadSchema,
        description: 'Trigger file download via PagesBrowser',
      },
      {
        signal: WorkspaceSignalType.RENDER,
        type: WorkspaceDataType.RENDER_PAYLOAD,
        schema: workspaceRenderPayloadSchema,
        description: 'Render full-tab Workspace UI inside WorkspaceUca',
      },
      {
        signal: WorkspaceSignalType.HASH_CHANGED,
        type: WorkspaceDataType.HASH_CHANGED_PAYLOAD,
        schema: workspaceHashChangedPayloadSchema,
        description: 'Propagate active tab/property hash change to WorkspaceUca',
      },
      {
        signal: WorkspaceSignalType.TOAST_SHOW,
        type: WorkspaceDataType.TOAST_SHOW_PAYLOAD,
        schema: workspaceToastShowPayloadSchema,
        description: 'Show a transient toast message in WorkspaceUca',
      },
    ],
  };

  public constructor(id: string = WorkspaceAppUca.__ID__) {
    super(id);
  }

  protected override catalog(): Cooky {
    return [
      this.addToCatalog(PageStorage),
      this.addToCatalog(PagesBookmarks),
      this.addToCatalog(PagesIndexedDb),
      this.addToCatalog(PagesCache),
      this.addToCatalog(PagesBrowser),
      this.addToCatalog(WorkspaceUca, {
        source: `${this.id}:${WorkspaceUca.__ID__}`,
      }),
    ];
  }

  protected override onReady(): void {
    const now = Date.now();
    const cleared = buildClearedWorkspacePendingSlotsPatch();
    this.updateDisposition({
      ...cleared,
      ready: true,
      pendingStorageGet: { all: true, area: 'local', timestamp: now },
      pendingSessionStorageGet: { all: true, area: 'session', timestamp: now },
      pendingBookmarksCheck: { timestamp: now },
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
        payload: {
          cacheName: WORKSPACE_MODELS_CACHE_NAME,
        },
        timestamp: now,
      },
      pendingBrowserReadHash: { reason: 'init', timestamp: now },
    });
  }

  private handleStorageGot(signal: Signal): void {
    const patch = buildWorkspaceStorageGotPatch(signal?.value, this.body);
    if (patch) {
      this.updateDisposition(patch);
    }
  }

  private handleStorageMutated(_signal: Signal): void {
    const cleared = buildClearedWorkspacePendingSlotsPatch();
    this.updateDisposition({
      ...cleared,
      pendingStorageGet: { all: true, area: 'local', timestamp: Date.now() },
    });
  }

  private handleStorageChanged(signal: Signal): void {
    const value = signal?.value as { areaName?: string } | undefined;
    const isLocal = !value?.areaName || value.areaName === 'local';
    if (isLocal) {
      const cleared = buildClearedWorkspacePendingSlotsPatch();
      this.updateDisposition({
        ...cleared,
        pendingStorageGet: { all: true, area: 'local', timestamp: Date.now() },
      });
    }
  }

  private handleClearPendingError(_signal: Signal): void {
    const cleared = buildClearedWorkspacePendingSlotsPatch();
    this.updateDisposition({
      ...cleared,
      pendingLogsDownloadRequest: null,
    });
  }

  private handleBookmarksPermission(signal: Signal): void {
    const payload = signal?.value as { granted?: boolean } | undefined;
    const granted = Boolean(payload?.granted);
    const now = Date.now();
    const prev = this.body?.bookmarksState;
    const nextState: WorkspaceBookmarksState = {
      granted,
      folderId: granted ? (prev?.folderId ?? null) : null,
      items: granted ? (prev?.items ?? []) : [],
      lastSyncedAt: prev?.lastSyncedAt ?? null,
    };
    const language = this.body?.language || resolveWorkspaceLanguage(this.body?.storageEntries);
    const cleared = buildClearedWorkspacePendingSlotsPatch();
    const pendingViewRender = buildPendingWorkspaceViewRender(
      this.body?.storageEntries ?? {},
      nextState,
      this.body?.enginesStatus,
      this.body?.initialTab,
      this.body?.initialPropertyId,
      language,
      now,
    );
    const patch: Partial<WorkspaceAppBody> = {
      ...cleared,
      bookmarksState: nextState,
      pendingViewRender,
      ...(granted ? { pendingBookmarksList: { language, timestamp: now } } : {}),
    };
    this.updateDisposition(patch);
  }

  private handleBookmarksDataset(signal: Signal): void {
    const patch = buildWorkspaceBookmarksDatasetPatch(signal?.value, this.body);
    this.updateDisposition(patch);
  }

  private handleBookmarksUpserted(signal: Signal): void {
    const payload = signal?.value as
      | { folderId?: string | null; item?: Record<string, unknown> }
      | undefined;
    const prev = this.body?.bookmarksState;
    const existingItems = prev?.items ?? [];
    const nextItems = payload?.item
      ? [payload.item, ...existingItems.filter((entry) => entry.id !== payload.item?.id)]
      : existingItems;
    const now = Date.now();
    const nextState: WorkspaceBookmarksState = {
      granted: true,
      folderId: payload?.folderId ?? prev?.folderId ?? null,
      items: nextItems,
      lastSyncedAt: now,
    };
    const patch = buildWorkspaceBookmarksStateRenderPatch(nextState, this.body, now);
    this.updateDisposition(patch);
  }

  private handleBookmarksRemoved(signal: Signal): void {
    const payload = signal?.value as
      | { folderId?: string | null; removedIds?: string[] }
      | undefined;
    const prev = this.body?.bookmarksState;
    const removedSet = new Set(payload?.removedIds ?? []);
    const nextItems = (prev?.items ?? []).filter(
      (entry) => !removedSet.has(String(entry.id ?? '')),
    );
    const now = Date.now();
    const nextState: WorkspaceBookmarksState = {
      granted: prev?.granted ?? true,
      folderId: payload?.folderId ?? prev?.folderId ?? null,
      items: nextItems,
      lastSyncedAt: now,
    };
    const patch = buildWorkspaceBookmarksStateRenderPatch(nextState, this.body, now);
    this.updateDisposition(patch);
  }

  private handleBookmarksChanged(_signal: Signal): void {
    const language = this.body?.language || resolveWorkspaceLanguage(this.body?.storageEntries);
    const cleared = buildClearedWorkspacePendingSlotsPatch();
    this.updateDisposition({
      ...cleared,
      pendingBookmarksList: { language, timestamp: Date.now() },
    });
  }

  private handleIndexedDbInspected(signal: Signal): void {
    const parsed = indexedDbInspectedResultSchema.safeParse(signal?.value);
    if (parsed.success) {
      const patch = buildWorkspaceIndexedDbInspectedPatch(parsed.data, this.body);
      this.updateDisposition(patch);
    }
  }

  private handleIndexedDbDeleted(signal: Signal): void {
    const parsed = indexedDbDeletedResultSchema.safeParse(signal?.value);
    if (parsed.success) {
      const patch = buildWorkspaceIndexedDbDeletedPatch(parsed.data, this.body);
      this.updateDisposition(patch);
    }
  }

  private handleCacheInspected(signal: Signal): void {
    const parsed = cacheInspectedResultSchema.safeParse(signal?.value);
    if (parsed.success) {
      const patch = buildWorkspaceCacheInspectedPatch(parsed.data, this.body);
      this.updateDisposition(patch);
    }
  }

  private handleCacheDeleted(signal: Signal): void {
    const parsed = cacheDeletedResultSchema.safeParse(signal?.value);
    if (parsed.success) {
      const patch = buildWorkspaceCacheDeletedPatch(parsed.data, this.body);
      this.updateDisposition(patch);
    }
  }

  private handleBrowserHashChanged(signal: Signal): void {
    const parsed = browserHashChangedPayloadSchema.safeParse(signal?.value);
    if (parsed.success) {
      const patch = buildWorkspaceHashChangedPatch(parsed.data.hash);
      this.updateDisposition(patch);
    }
  }

  private handleBrowserTextCopied(signal: Signal): void {
    const parsed = browserTextCopiedPayloadSchema.safeParse(signal?.value);
    if (parsed.success) {
      const patch = buildWorkspaceBrowserTextCopiedPatch(parsed.data.copied, this.body);
      this.updateDisposition(patch);
    }
  }

  private handleBrowserFileDownloaded(signal: Signal): void {
    const parsed = browserFileDownloadedPayloadSchema.safeParse(signal?.value);
    if (parsed.success) {
      const patch = buildWorkspaceBrowserFileDownloadedPatch(parsed.data.downloaded, this.body);
      this.updateDisposition(patch);
    }
  }

  private handlePropertyAction(signal: Signal): void {
    const parsed = workspacePropertyActionSchema.safeParse(signal?.value);
    if (parsed.success) {
      const now = Date.now();
      const action = parsed.data;
      const mutation = buildPropertyMutationEntries(this.body?.storageEntries, action);
      const language = this.body?.language || resolveWorkspaceLanguage(this.body?.storageEntries);
      const shouldRemoveBookmark =
        action.type === 'remove' && Boolean(this.body?.bookmarksState?.granted);
      const cleared = buildClearedWorkspacePendingSlotsPatch();
      this.updateDisposition({
        ...cleared,
        pendingStorageSet: { entries: mutation.entries, timestamp: now },
        ...(shouldRemoveBookmark
          ? {
              pendingBookmarksRemove: {
                propertyId: action.propertyId,
                ...(mutation.removedPropertyUrl ? { url: mutation.removedPropertyUrl } : {}),
                language,
                timestamp: now,
              },
            }
          : {}),
      });
    }
  }

  private handleAppointmentAction(signal: Signal): void {
    const parsed = workspaceAppointmentActionSchema.safeParse(signal?.value);
    if (parsed.success) {
      const entries = buildAppointmentMutationEntries(this.body?.storageEntries, parsed.data);
      const cleared = buildClearedWorkspacePendingSlotsPatch();
      this.updateDisposition({
        ...cleared,
        pendingStorageSet: { entries, timestamp: Date.now() },
      });
    }
  }

  private handleHistoryAction(signal: Signal): void {
    const parsed = workspaceHistoryActionSchema.safeParse(signal?.value);
    if (parsed.success) {
      const entries = buildHistoryMutationEntries(this.body?.storageEntries, parsed.data);
      const cleared = buildClearedWorkspacePendingSlotsPatch();
      this.updateDisposition({
        ...cleared,
        pendingStorageSet: { entries, timestamp: Date.now() },
      });
    }
  }

  private handleProfileAction(signal: Signal): void {
    const parsed = workspaceProfileActionSchema.safeParse(signal?.value);
    if (parsed.success) {
      const mutation = buildProfileMutationResult(this.body?.storageEntries, parsed.data);
      const patch = buildWorkspaceProfileActionPatch(mutation);
      this.updateDisposition(patch);
    }
  }

  private handleStorageAction(signal: Signal): void {
    const parsed = workspaceStorageActionSchema.safeParse(signal?.value);
    if (parsed.success) {
      const patch = buildWorkspaceStorageActionPatch(parsed.data, this.body);
      this.updateDisposition(patch);
    }
  }

  private handleBookmarksAction(signal: Signal): void {
    const parsed = workspaceBookmarksActionSchema.safeParse(signal?.value);
    if (parsed.success) {
      const patch = buildWorkspaceBookmarksActionPatch(parsed.data, this.body);
      this.updateDisposition(patch);
    }
  }

  private handleUtilityAction(signal: Signal): void {
    const parsed = workspaceUtilityActionSchema.safeParse(signal?.value);
    if (parsed.success) {
      const patch = buildWorkspaceUtilityActionPatch(parsed.data, this.body);
      this.updateDisposition(patch);
    }
  }

  @onDispositionPresent<WorkspacePendingStorageGet>('pendingStorageGet')
  private onPendingStorageGetPresent(payload: WorkspacePendingStorageGet): void {
    const requestPayload = payload.all
      ? { all: true, area: payload.area ?? 'local' }
      : { keys: payload.keys ?? [] };
    this.pulse(StorageSignalType.GET, requestPayload);
  }

  @onDispositionPresent<WorkspacePendingSessionStorageGet>('pendingSessionStorageGet')
  private onPendingSessionStorageGetPresent(payload: WorkspacePendingSessionStorageGet): void {
    this.pulse(StorageSignalType.GET, { all: payload.all, area: payload.area });
  }

  @onDispositionPresent<WorkspacePendingStorageSet>('pendingStorageSet')
  private onPendingStorageSetPresent(payload: WorkspacePendingStorageSet): void {
    this.pulse(StorageSignalType.SET, { entries: payload.entries });
  }

  @onDispositionPresent<WorkspacePendingStorageRemove>('pendingStorageRemove')
  private onPendingStorageRemovePresent(payload: WorkspacePendingStorageRemove): void {
    this.pulse(StorageSignalType.REMOVE, { keys: payload.keys });
  }

  @onDispositionPresent<WorkspacePendingTimestamp>('pendingStorageClear')
  private onPendingStorageClearPresent(_payload: WorkspacePendingTimestamp): void {
    this.pulse(StorageSignalType.CLEAR, {});
  }

  @onDispositionPresent<WorkspacePendingTimestamp>('pendingBookmarksCheck')
  private onPendingBookmarksCheckPresent(_payload: WorkspacePendingTimestamp): void {
    this.pulse(BookmarksSignalType.CHECK_PERMISSION, {});
  }

  @onDispositionPresent<WorkspacePendingTimestamp>('pendingBookmarksRequest')
  private onPendingBookmarksRequestPresent(_payload: WorkspacePendingTimestamp): void {
    this.pulse(BookmarksSignalType.REQUEST_PERMISSION, {});
  }

  @onDispositionPresent<WorkspacePendingBookmarksList>('pendingBookmarksList')
  private onPendingBookmarksListPresent(payload: WorkspacePendingBookmarksList): void {
    this.pulse(BookmarksSignalType.LIST, {
      ...(payload.language ? { language: payload.language } : {}),
    });
  }

  @onDispositionPresent<WorkspacePendingBookmarksSync>('pendingBookmarksSync')
  private onPendingBookmarksSyncPresent(payload: WorkspacePendingBookmarksSync): void {
    this.pulse(BookmarksSignalType.SYNC_PROPERTIES, {
      ...(payload.properties ? { properties: payload.properties } : {}),
      ...(payload.language ? { language: payload.language } : {}),
      ...(typeof payload.pruneOrphans === 'boolean'
        ? { pruneOrphans: payload.pruneOrphans }
        : {}),
    });
  }

  @onDispositionPresent<WorkspacePendingBookmarksRemove>('pendingBookmarksRemove')
  private onPendingBookmarksRemovePresent(payload: WorkspacePendingBookmarksRemove): void {
    this.pulse(BookmarksSignalType.REMOVE, {
      ...(payload.propertyId ? { propertyId: payload.propertyId } : {}),
      ...(payload.url ? { url: payload.url } : {}),
      ...(payload.bookmarkId ? { bookmarkId: payload.bookmarkId } : {}),
      ...(payload.language ? { language: payload.language } : {}),
    });
  }

  @onDispositionPresent<WorkspacePendingIndexedDbCommand>('pendingIndexedDbCommand')
  private onPendingIndexedDbCommandPresent(command: WorkspacePendingIndexedDbCommand): void {
    this.pulse(command.signal, command.payload);
  }

  @onDispositionPresent<WorkspacePendingCacheCommand>('pendingCacheCommand')
  private onPendingCacheCommandPresent(command: WorkspacePendingCacheCommand): void {
    this.pulse(command.signal, command.payload);
  }

  @onDispositionPresent<WorkspacePendingBrowserReadHash>('pendingBrowserReadHash')
  private onPendingBrowserReadHashPresent(payload: WorkspacePendingBrowserReadHash): void {
    this.pulse(BrowserSignalType.READ_HASH, {
      ...(payload.reason ? { reason: payload.reason } : {}),
    });
  }

  @onDispositionPresent<WorkspacePendingBrowserReplaceHash>('pendingBrowserReplaceHash')
  private onPendingBrowserReplaceHashPresent(payload: WorkspacePendingBrowserReplaceHash): void {
    this.pulse(BrowserSignalType.REPLACE_HASH, {
      hash: payload.hash,
    });
  }

  @onDispositionPresent<WorkspacePendingBrowserCopyText>('pendingBrowserCopyText')
  private onPendingBrowserCopyTextPresent(payload: WorkspacePendingBrowserCopyText): void {
    this.pulse(BrowserSignalType.COPY_TEXT, {
      text: payload.text,
      ...(payload.requestId ? { requestId: payload.requestId } : {}),
    });
  }

  @onDispositionPresent<WorkspacePendingBrowserDownloadFile>('pendingBrowserDownloadFile')
  private onPendingBrowserDownloadFilePresent(payload: WorkspacePendingBrowserDownloadFile): void {
    this.pulse(BrowserSignalType.DOWNLOAD_FILE, {
      filename: payload.filename,
      content: payload.content,
      ...(payload.mimeType ? { mimeType: payload.mimeType } : {}),
      ...(payload.requestId ? { requestId: payload.requestId } : {}),
    });
  }

  @onDispositionPresent<WorkspacePendingToastShow>('pendingToastShow')
  private onPendingToastShowPresent(payload: WorkspacePendingToastShow): void {
    this.pulse(WorkspaceSignalType.TOAST_SHOW, {
      message: payload.message,
    });
  }

  @onDispositionPresent<WorkspacePendingHashChanged>('pendingHashChanged')
  private onPendingHashChangedPresent(payload: WorkspacePendingHashChanged): void {
    const validTab = resolveWorkspaceTab(payload.tab);
    this.pulse(WorkspaceSignalType.HASH_CHANGED, {
      ...(validTab ? { tab: validTab } : {}),
      ...(payload.propertyId ? { propertyId: payload.propertyId } : {}),
    });
  }

  @onDispositionPresent<WorkspacePendingViewRender>('pendingViewRender')
  private onPendingViewRenderPresent(payload: WorkspacePendingViewRender): void {
    const bs = payload.bookmarksState;
    const mappedBookmarksState = bs
      ? {
          granted: bs.granted,
          ...(bs.folderId ? { folderId: bs.folderId } : {}),
          syncedCount: bs.items.length,
        }
      : undefined;
    const initialTab = resolveWorkspaceTab(payload.initialTab);
    this.pulse(WorkspaceSignalType.RENDER, {
      storageEntries: payload.storageEntries,
      ...(mappedBookmarksState ? { bookmarksState: mappedBookmarksState } : {}),
      ...(payload.enginesStatus ? { enginesStatus: payload.enginesStatus } : {}),
      ...(initialTab ? { initialTab } : {}),
      ...(payload.initialPropertyId ? { initialPropertyId: payload.initialPropertyId } : {}),
      ...(payload.language ? { language: payload.language } : {}),
    });
  }
}

export default WorkspaceAppUca;
