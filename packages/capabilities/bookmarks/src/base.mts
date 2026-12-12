import {
  Capability,
  onDispositionPresent,
  type Disposition,
  type Signal,
} from '@christian-marino-alvarez/uca-core';
import {
  BOOKMARKS_CAPABILITY_ID,
  BOOKMARKS_FOLDER_ID_STORAGE_KEY,
  BOOKMARKS_PERMISSION_NAME,
  BOOKMARKS_USER_PROPERTIES_KEY,
  DataType,
  DEFAULT_BOOKMARKS_BODY,
  SignalType,
} from './constants.mts';
import {
  buildClearedBookmarksPendingSlotsPatch,
  findNhikoFolderInTree,
  formatBookmarkTitle,
  mapChromeBookmarkNodeToItem,
  mapChromeBookmarkNodesToItems,
  normalizeStoredPropertiesForBookmarks,
  resolveBookmarksFolderTitle,
  resolveErrorMessage,
  resolveOtherBookmarksParentId,
  urlsMatchForBookmark,
} from './helpers.mts';
import {
  bookmarksBodySchema,
  changedPayloadSchema,
  checkPermissionPayloadSchema,
  errorPayloadSchema,
  listBookmarksPayloadSchema,
  listedPayloadSchema,
  permissionPayloadSchema,
  removeBookmarkPayloadSchema,
  removedPayloadSchema,
  requestPermissionPayloadSchema,
  syncedPayloadSchema,
  syncPropertiesPayloadSchema,
  upsertBookmarkPayloadSchema,
  upsertedPayloadSchema,
} from './schema.mts';
import type {
  BookmarkItem,
  BookmarkPropertyInput,
  BookmarksBody,
  ChangedPayload,
  ErrorPayload,
  ListBookmarksPayload,
  ListedPayload,
  PermissionPayload,
  RemoveBookmarkPayload,
  RemovedPayload,
  SyncPropertiesPayload,
  SyncedPayload,
  UpsertBookmarkPayload,
  UpsertedPayload,
} from './types.mts';

export abstract class Bookmarks extends Capability<BookmarksBody> {
  public static readonly __ID__: string = BOOKMARKS_CAPABILITY_ID;
  public static readonly AIM: string =
    'Manage optional browser bookmarks permission and sync saved properties into a dedicated bookmarks folder';

  public static override disposition: Disposition<BookmarksBody> = {
    aim: {
      description: Bookmarks.AIM,
      body: { ...DEFAULT_BOOKMARKS_BODY, items: [] },
    },
    reactTo: [
      SignalType.CHECK_PERMISSION,
      SignalType.REQUEST_PERMISSION,
      SignalType.LIST,
      SignalType.SYNC_PROPERTIES,
      SignalType.UPSERT,
      SignalType.REMOVE,
    ],
    inputs: [
      {
        signal: SignalType.CHECK_PERMISSION,
        type: DataType.CHECK_PERMISSION,
        schema: checkPermissionPayloadSchema,
        handler: Bookmarks.prototype.handleCheckPermission as any,
        description: 'Check whether optional bookmarks permission is currently granted',
      },
      {
        signal: SignalType.REQUEST_PERMISSION,
        type: DataType.REQUEST_PERMISSION,
        schema: requestPermissionPayloadSchema,
        handler: Bookmarks.prototype.handleRequestPermission as any,
        description: 'Request optional bookmarks permission (interactive in Pages scope only)',
      },
      {
        signal: SignalType.LIST,
        type: DataType.LIST,
        schema: listBookmarksPayloadSchema,
        handler: Bookmarks.prototype.handleList as any,
        description: 'List bookmarks stored inside the dedicated Nhiko folder',
      },
      {
        signal: SignalType.SYNC_PROPERTIES,
        type: DataType.SYNC_PROPERTIES,
        schema: syncPropertiesPayloadSchema,
        handler: Bookmarks.prototype.handleSyncProperties as any,
        description: 'Synchronize saved properties with the dedicated Nhiko bookmarks folder',
      },
      {
        signal: SignalType.UPSERT,
        type: DataType.UPSERT,
        schema: upsertBookmarkPayloadSchema,
        handler: Bookmarks.prototype.handleUpsert as any,
        description: 'Create or update a single property bookmark in the dedicated Nhiko folder',
      },
      {
        signal: SignalType.REMOVE,
        type: DataType.REMOVE,
        schema: removeBookmarkPayloadSchema,
        handler: Bookmarks.prototype.handleRemove as any,
        description: 'Remove a property bookmark by bookmarkId, url, or propertyId',
      },
    ],
    outputs: [
      {
        signal: SignalType.PERMISSION,
        type: DataType.PERMISSION,
        schema: permissionPayloadSchema,
        description: 'Current or updated bookmarks permission state',
      },
      {
        signal: SignalType.LISTED,
        type: DataType.LISTED,
        schema: listedPayloadSchema,
        description: 'Bookmarks currently stored in the dedicated Nhiko folder',
      },
      {
        signal: SignalType.SYNCED,
        type: DataType.SYNCED,
        schema: syncedPayloadSchema,
        description: 'Summary and resulting items after property-to-bookmark synchronization',
      },
      {
        signal: SignalType.UPSERTED,
        type: DataType.UPSERTED,
        schema: upsertedPayloadSchema,
        description: 'Result of creating or updating a single property bookmark',
      },
      {
        signal: SignalType.REMOVED,
        type: DataType.REMOVED,
        schema: removedPayloadSchema,
        description: 'Result of removing one or more property bookmarks',
      },
      {
        signal: SignalType.CHANGED,
        type: DataType.CHANGED,
        schema: changedPayloadSchema,
        description: 'External bookmark or permission change observed inside the dedicated folder',
      },
      {
        signal: SignalType.ERROR,
        type: DataType.ERROR,
        schema: errorPayloadSchema,
        description: 'Error raised during a bookmarks capability operation',
      },
    ],
  };

  public constructor(id: string = Bookmarks.__ID__) {
    super(id);
  }

  private handleCheckPermission(signal: Signal): void {
    const raw = this.extractPayload(signal.value);
    const parsed = checkPermissionPayloadSchema.safeParse(raw);
    if (!parsed.success) {
      this.commitPendingError('check-permission', parsed.error.message);
    } else {
      void this.executeCheckPermission(parsed.data?.requestId);
    }
  }

  private handleRequestPermission(signal: Signal): void {
    const raw = this.extractPayload(signal.value);
    const parsed = requestPermissionPayloadSchema.safeParse(raw);
    if (!parsed.success) {
      this.commitPendingError('request-permission', parsed.error.message);
    } else {
      void this.executeRequestPermission(parsed.data?.requestId);
    }
  }

  private handleList(signal: Signal): void {
    const raw = this.extractPayload(signal.value);
    const parsed = listBookmarksPayloadSchema.safeParse(raw);
    if (!parsed.success) {
      this.commitPendingError('list', parsed.error.message);
    } else {
      void this.executeList(parsed.data);
    }
  }

  private handleSyncProperties(signal: Signal): void {
    const raw = this.extractPayload(signal.value);
    const parsed = syncPropertiesPayloadSchema.safeParse(raw);
    if (!parsed.success) {
      this.commitPendingError('sync-properties', parsed.error.message);
    } else {
      void this.executeSyncProperties(parsed.data);
    }
  }

  private handleUpsert(signal: Signal): void {
    const raw = this.extractPayload(signal.value);
    const parsed = upsertBookmarkPayloadSchema.safeParse(raw);
    if (!parsed.success) {
      this.commitPendingError('upsert', parsed.error.message);
    } else {
      void this.executeUpsert(parsed.data);
    }
  }

  private handleRemove(signal: Signal): void {
    const raw = this.extractPayload(signal.value);
    const parsed = removeBookmarkPayloadSchema.safeParse(raw);
    if (!parsed.success) {
      this.commitPendingError('remove', parsed.error.message);
    } else {
      void this.executeRemove(parsed.data);
    }
  }

  protected abstract resolveRequestPermission(requestId?: string): Promise<PermissionPayload>;

  protected beginMutation(): void {}

  protected endMutation(): void {}

  protected onBookmarksStateUpdated(
    _granted: boolean,
    _folderId: string | null,
    _items: BookmarkItem[],
  ): void {}

  protected commitPendingError(operation: string, message: string, requestId?: string): void {
    const clearPatch = buildClearedBookmarksPendingSlotsPatch();
    const errorPayload: ErrorPayload = { operation, message, requestId };
    this.updateDisposition({
      ...clearPatch,
      pendingError: errorPayload,
    });
  }

  protected async hasBookmarksPermission(): Promise<boolean> {
    let granted = false;
    if (typeof chrome !== 'undefined' && chrome.permissions?.contains) {
      try {
        granted = await chrome.permissions.contains({
          permissions: [BOOKMARKS_PERMISSION_NAME],
        });
      } catch {
        granted = false;
      }
    }
    return granted;
  }

  protected hasBookmarksApi(): boolean {
    const available = typeof chrome !== 'undefined' && Boolean(chrome.bookmarks?.getTree);
    return available;
  }

  protected async readStoredPropertiesFallback(): Promise<BookmarkPropertyInput[]> {
    let properties: BookmarkPropertyInput[] = [];
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      const stored = await chrome.storage.local.get(BOOKMARKS_USER_PROPERTIES_KEY);
      properties = normalizeStoredPropertiesForBookmarks(stored[BOOKMARKS_USER_PROPERTIES_KEY]);
    }
    return properties;
  }

  protected async verifyExistingFolderId(folderId: string): Promise<string | null> {
    let verifiedId: string | null = null;
    try {
      const nodes = await chrome.bookmarks.get(folderId);
      const folderNode = nodes[0];
      if (folderNode && !folderNode.url) {
        verifiedId = folderNode.id;
      }
    } catch {
      verifiedId = null;
    }
    return verifiedId;
  }

  protected hasStorageLocal(): boolean {
    const available = typeof chrome !== 'undefined' && Boolean(chrome.storage?.local);
    return available;
  }

  protected async readStoredFolderId(): Promise<string | null> {
    let verifiedId: string | null = null;
    const stored = this.hasStorageLocal()
      ? await chrome.storage.local.get(BOOKMARKS_FOLDER_ID_STORAGE_KEY)
      : null;
    const rawId = stored?.[BOOKMARKS_FOLDER_ID_STORAGE_KEY];
    if (typeof rawId === 'string' && rawId.length > 0) {
      verifiedId = await this.verifyExistingFolderId(rawId);
    }
    return verifiedId;
  }

  protected async persistFolderId(folderId: string | null): Promise<void> {
    const canPersist = this.hasStorageLocal();
    if (canPersist && folderId !== null) {
      await chrome.storage.local.set({ [BOOKMARKS_FOLDER_ID_STORAGE_KEY]: folderId });
    }
    if (canPersist && folderId === null) {
      await chrome.storage.local.remove(BOOKMARKS_FOLDER_ID_STORAGE_KEY);
    }
  }

  protected async findExistingFolderInTree(): Promise<string | null> {
    const tree = await chrome.bookmarks.getTree();
    const existing = findNhikoFolderInTree(tree);
    const resolvedId = existing ? existing.id : null;
    return resolvedId;
  }

  protected async createNhikoBookmarksFolder(language?: string): Promise<string> {
    const tree = await chrome.bookmarks.getTree();
    const parentId = resolveOtherBookmarksParentId(tree);
    const title = resolveBookmarksFolderTitle(language);
    const created = await chrome.bookmarks.create({ parentId, title });
    return created.id;
  }

  protected async resolveOrCreateFolderId(
    language?: string,
    createIfMissing: boolean = true,
  ): Promise<string | null> {
    let folderId = await this.readStoredFolderId();
    if (folderId === null) {
      folderId = await this.findExistingFolderInTree();
    }
    if (folderId === null && createIfMissing) {
      folderId = await this.createNhikoBookmarksFolder(language);
    }
    if (folderId !== null) {
      await this.persistFolderId(folderId);
    }
    return folderId;
  }

  protected async listFolderItems(folderId: string | null): Promise<BookmarkItem[]> {
    let items: BookmarkItem[] = [];
    if (folderId !== null && this.hasBookmarksApi()) {
      const children = await chrome.bookmarks.getChildren(folderId);
      items = mapChromeBookmarkNodesToItems(children);
    }
    return items;
  }

  private async executeCheckPermission(requestId?: string): Promise<void> {
    const clearPatch = buildClearedBookmarksPendingSlotsPatch();
    this.updateDisposition(clearPatch);
    let patch: Partial<BookmarksBody>;
    try {
      const granted = await this.hasBookmarksPermission();
      const pendingPermission: PermissionPayload = { granted, requestId };
      this.onBookmarksStateUpdated(
        granted,
        this.disposition.aim.body?.folderId ?? null,
        this.disposition.aim.body?.items ?? [],
      );
      patch = {
        ...clearPatch,
        granted,
        pendingPermission,
      };
    } catch (err: unknown) {
      const message = resolveErrorMessage(err);
      patch = {
        ...clearPatch,
        pendingError: { operation: 'check-permission', message, requestId },
      };
    }
    this.updateDisposition(patch);
  }

  private async executeRequestPermission(requestId?: string): Promise<void> {
    const clearPatch = buildClearedBookmarksPendingSlotsPatch();
    this.updateDisposition(clearPatch);
    let patch: Partial<BookmarksBody>;
    try {
      const permissionPayload = await this.resolveRequestPermission(requestId);
      const currentGranted =
        permissionPayload.canRequestInEngine === false
          ? await this.hasBookmarksPermission()
          : permissionPayload.granted;
      this.onBookmarksStateUpdated(
        currentGranted,
        this.disposition.aim.body?.folderId ?? null,
        this.disposition.aim.body?.items ?? [],
      );
      patch = {
        ...clearPatch,
        granted: currentGranted,
        pendingPermission: permissionPayload,
      };
    } catch (err: unknown) {
      const message = resolveErrorMessage(err);
      patch = {
        ...clearPatch,
        pendingError: { operation: 'request-permission', message, requestId },
      };
    }
    this.updateDisposition(patch);
  }

  private async executeList(payload: ListBookmarksPayload): Promise<void> {
    const requestId = payload?.requestId;
    const clearPatch = buildClearedBookmarksPendingSlotsPatch();
    this.updateDisposition(clearPatch);
    let patch: Partial<BookmarksBody>;
    try {
      const granted = await this.hasBookmarksPermission();
      const canRead = granted && this.hasBookmarksApi();
      const folderId = canRead ? await this.resolveOrCreateFolderId(payload?.language, false) : null;
      const items = canRead ? await this.listFolderItems(folderId) : [];
      this.onBookmarksStateUpdated(granted, folderId, items);
      const pendingListed: ListedPayload = { granted, folderId, items, requestId };
      patch = {
        ...clearPatch,
        granted,
        folderId,
        items,
        pendingListed,
      };
    } catch (err: unknown) {
      const message = resolveErrorMessage(err);
      patch = {
        ...clearPatch,
        pendingError: { operation: 'list', message, requestId },
      };
    }
    this.updateDisposition(patch);
  }

  private async updateBookmarkIfChanged(
    existing: chrome.bookmarks.BookmarkTreeNode,
    targetTitle: string,
    targetUrl: string,
  ): Promise<boolean> {
    let updated = false;
    if (existing.title !== targetTitle || existing.url !== targetUrl) {
      await chrome.bookmarks.update(existing.id, { title: targetTitle, url: targetUrl });
      updated = true;
    }
    return updated;
  }

  private async syncSinglePropertyBookmark(
    folderId: string,
    property: BookmarkPropertyInput,
    children: readonly chrome.bookmarks.BookmarkTreeNode[],
    matchedChildIds: Set<string>,
  ): Promise<{ created: boolean; updated: boolean }> {
    const targetTitle = formatBookmarkTitle(property);
    const targetUrl = property.url.trim();
    const existing = children.find(
      (child) =>
        !matchedChildIds.has(child.id) &&
        typeof child.url === 'string' &&
        urlsMatchForBookmark(child.url, targetUrl),
    );
    let created = false;
    let updated = false;
    if (existing) {
      matchedChildIds.add(existing.id);
      updated = await this.updateBookmarkIfChanged(existing, targetTitle, targetUrl);
    } else {
      const createdNode = await chrome.bookmarks.create({
        parentId: folderId,
        title: targetTitle,
        url: targetUrl,
      });
      matchedChildIds.add(createdNode.id);
      created = true;
    }
    return { created, updated };
  }

  private async pruneOrphanBookmarks(
    children: readonly chrome.bookmarks.BookmarkTreeNode[],
    matchedChildIds: Set<string>,
  ): Promise<number> {
    let removedCount = 0;
    for (const child of children) {
      if (typeof child.url === 'string' && !matchedChildIds.has(child.id)) {
        await chrome.bookmarks.remove(child.id);
        removedCount += 1;
      }
    }
    return removedCount;
  }

  private async performFolderSync(
    folderId: string,
    properties: readonly BookmarkPropertyInput[],
    pruneOrphans: boolean,
  ): Promise<{
    createdCount: number;
    updatedCount: number;
    removedCount: number;
    items: BookmarkItem[];
  }> {
    this.beginMutation();
    let createdCount = 0;
    let updatedCount = 0;
    let removedCount = 0;
    let items: BookmarkItem[] = [];
    try {
      const rawChildren = await chrome.bookmarks.getChildren(folderId);
      const children = [...rawChildren];
      const matchedChildIds = new Set<string>();
      for (const property of properties) {
        const step = await this.syncSinglePropertyBookmark(
          folderId,
          property,
          children,
          matchedChildIds,
        );
        if (step.created) {
          createdCount += 1;
        }
        if (step.updated) {
          updatedCount += 1;
        }
      }
      if (pruneOrphans) {
        removedCount = await this.pruneOrphanBookmarks(children, matchedChildIds);
      }
      items = await this.listFolderItems(folderId);
    } finally {
      this.endMutation();
    }
    return { createdCount, updatedCount, removedCount, items };
  }

  private async executeSyncProperties(payload: SyncPropertiesPayload): Promise<void> {
    const requestId = payload?.requestId;
    const clearPatch = buildClearedBookmarksPendingSlotsPatch();
    this.updateDisposition(clearPatch);
    let patch: Partial<BookmarksBody>;
    let stateToSync: { granted: boolean; folderId: string | null; items: BookmarkItem[] } | null =
      null;
    try {
      const granted = await this.hasBookmarksPermission();
      const canSync = granted && this.hasBookmarksApi();
      if (!canSync) {
        const emptySync: SyncedPayload = {
          granted: false,
          folderId: null,
          createdCount: 0,
          updatedCount: 0,
          removedCount: 0,
          items: [],
          requestId,
        };
        stateToSync = { granted: false, folderId: null, items: [] };
        patch = {
          ...clearPatch,
          granted: false,
          folderId: null,
          items: [],
          pendingSynced: emptySync,
        };
      } else {
        const properties = Array.isArray(payload?.properties)
          ? payload.properties
          : await this.readStoredPropertiesFallback();
        const folderId = await this.resolveOrCreateFolderId(payload?.language, true);
        const pruneOrphans = payload?.pruneOrphans !== false;
        const result =
          folderId !== null
            ? await this.performFolderSync(folderId, properties, pruneOrphans)
            : { createdCount: 0, updatedCount: 0, removedCount: 0, items: [] };
        stateToSync = { granted: true, folderId, items: result.items };
        const pendingSynced: SyncedPayload = {
          granted: true,
          folderId,
          createdCount: result.createdCount,
          updatedCount: result.updatedCount,
          removedCount: result.removedCount,
          items: result.items,
          requestId,
        };
        patch = {
          ...clearPatch,
          granted: true,
          folderId,
          items: result.items,
          lastSyncedAt: Date.now(),
          pendingSynced,
        };
      }
    } catch (err: unknown) {
      const message = resolveErrorMessage(err);
      patch = {
        ...clearPatch,
        pendingError: { operation: 'sync-properties', message, requestId },
      };
    }
    if (stateToSync !== null) {
      this.onBookmarksStateUpdated(stateToSync.granted, stateToSync.folderId, stateToSync.items);
    }
    this.updateDisposition(patch);
  }

  private async performUpsertBookmark(
    folderId: string,
    property: BookmarkPropertyInput,
  ): Promise<{
    item: BookmarkItem | null;
    created: boolean;
    updated: boolean;
    items: BookmarkItem[];
  }> {
    this.beginMutation();
    let targetNode: chrome.bookmarks.BookmarkTreeNode | null = null;
    let created = false;
    let updated = false;
    let items: BookmarkItem[] = [];
    try {
      const children = await chrome.bookmarks.getChildren(folderId);
      const targetTitle = formatBookmarkTitle(property);
      const targetUrl = property.url.trim();
      const existing = children.find(
        (child) => typeof child.url === 'string' && urlsMatchForBookmark(child.url, targetUrl),
      );
      if (existing) {
        updated = await this.updateBookmarkIfChanged(existing, targetTitle, targetUrl);
        targetNode = updated
          ? { ...existing, title: targetTitle, url: targetUrl }
          : existing;
      } else {
        targetNode = await chrome.bookmarks.create({
          parentId: folderId,
          title: targetTitle,
          url: targetUrl,
        });
        created = true;
      }
      items = await this.listFolderItems(folderId);
    } finally {
      this.endMutation();
    }
    const item = targetNode ? mapChromeBookmarkNodeToItem(targetNode) : null;
    return { item, created, updated, items };
  }

  private async executeUpsert(payload: UpsertBookmarkPayload): Promise<void> {
    const requestId = payload.requestId;
    const clearPatch = buildClearedBookmarksPendingSlotsPatch();
    this.updateDisposition(clearPatch);
    let patch: Partial<BookmarksBody>;
    let stateToSync: { granted: boolean; folderId: string | null; items: BookmarkItem[] } | null =
      null;
    try {
      const granted = await this.hasBookmarksPermission();
      const canUpsert = granted && this.hasBookmarksApi();
      if (!canUpsert) {
        const deniedUpsert: UpsertedPayload = {
          granted: false,
          folderId: null,
          item: null,
          created: false,
          updated: false,
          requestId,
        };
        stateToSync = { granted: false, folderId: null, items: [] };
        patch = {
          ...clearPatch,
          granted: false,
          folderId: null,
          items: [],
          pendingUpserted: deniedUpsert,
        };
      } else {
        const folderId = await this.resolveOrCreateFolderId(payload.language, true);
        const result =
          folderId !== null
            ? await this.performUpsertBookmark(folderId, payload.property)
            : { item: null, created: false, updated: false, items: [] };
        stateToSync = { granted: true, folderId, items: result.items };
        const pendingUpserted: UpsertedPayload = {
          granted: true,
          folderId,
          item: result.item,
          created: result.created,
          updated: result.updated,
          requestId,
        };
        patch = {
          ...clearPatch,
          granted: true,
          folderId,
          items: result.items,
          pendingUpserted,
        };
      }
    } catch (err: unknown) {
      const message = resolveErrorMessage(err);
      patch = {
        ...clearPatch,
        pendingError: { operation: 'upsert', message, requestId },
      };
    }
    if (stateToSync !== null) {
      this.onBookmarksStateUpdated(stateToSync.granted, stateToSync.folderId, stateToSync.items);
    }
    this.updateDisposition(patch);
  }

  private async resolveTargetUrlForRemove(payload: RemoveBookmarkPayload): Promise<string | undefined> {
    let targetUrl = payload.url;
    if (targetUrl === undefined && payload.propertyId !== undefined) {
      const stored = await this.readStoredPropertiesFallback();
      const matched = stored.find((prop) => prop.id === payload.propertyId);
      targetUrl = matched?.url;
    }
    return targetUrl;
  }

  private findBookmarksToRemove(
    children: readonly chrome.bookmarks.BookmarkTreeNode[],
    bookmarkId: string | undefined,
    targetUrl: string | undefined,
  ): chrome.bookmarks.BookmarkTreeNode[] {
    const matches: chrome.bookmarks.BookmarkTreeNode[] = [];
    for (const child of children) {
      const matchesId = bookmarkId !== undefined && child.id === bookmarkId;
      const matchesUrl =
        targetUrl !== undefined &&
        typeof child.url === 'string' &&
        urlsMatchForBookmark(child.url, targetUrl);
      if (matchesId || matchesUrl) {
        matches.push(child);
      }
    }
    return matches;
  }

  private async performRemoveBookmarks(
    folderId: string,
    payload: RemoveBookmarkPayload,
  ): Promise<{ removedCount: number; removedIds: string[]; items: BookmarkItem[] }> {
    this.beginMutation();
    const removedIds: string[] = [];
    let items: BookmarkItem[] = [];
    try {
      const children = await chrome.bookmarks.getChildren(folderId);
      const targetUrl = await this.resolveTargetUrlForRemove(payload);
      const targets = this.findBookmarksToRemove(children, payload.bookmarkId, targetUrl);
      for (const target of targets) {
        await chrome.bookmarks.remove(target.id);
        removedIds.push(target.id);
      }
      items = await this.listFolderItems(folderId);
    } finally {
      this.endMutation();
    }
    return { removedCount: removedIds.length, removedIds, items };
  }

  private async executeRemove(payload: RemoveBookmarkPayload): Promise<void> {
    const requestId = payload.requestId;
    const clearPatch = buildClearedBookmarksPendingSlotsPatch();
    this.updateDisposition(clearPatch);
    let patch: Partial<BookmarksBody>;
    let stateToSync: { granted: boolean; folderId: string | null; items: BookmarkItem[] } | null =
      null;
    try {
      const granted = await this.hasBookmarksPermission();
      const canRemove = granted && this.hasBookmarksApi();
      if (!canRemove) {
        const deniedRemove: RemovedPayload = {
          granted: false,
          folderId: null,
          removedCount: 0,
          removedIds: [],
          requestId,
        };
        stateToSync = { granted: false, folderId: null, items: [] };
        patch = {
          ...clearPatch,
          granted: false,
          folderId: null,
          items: [],
          pendingRemoved: deniedRemove,
        };
      } else {
        const folderId = await this.resolveOrCreateFolderId(payload.language, false);
        const result =
          folderId !== null
            ? await this.performRemoveBookmarks(folderId, payload)
            : { removedCount: 0, removedIds: [], items: [] };
        stateToSync = { granted: true, folderId, items: result.items };
        const pendingRemoved: RemovedPayload = {
          granted: true,
          folderId,
          removedCount: result.removedCount,
          removedIds: result.removedIds,
          requestId,
        };
        patch = {
          ...clearPatch,
          granted: true,
          folderId,
          items: result.items,
          pendingRemoved,
        };
      }
    } catch (err: unknown) {
      const message = resolveErrorMessage(err);
      patch = {
        ...clearPatch,
        pendingError: { operation: 'remove', message, requestId },
      };
    }
    if (stateToSync !== null) {
      this.onBookmarksStateUpdated(stateToSync.granted, stateToSync.folderId, stateToSync.items);
    }
    this.updateDisposition(patch);
  }

  @onDispositionPresent<PermissionPayload>('pendingPermission')
  protected emitPendingPermission(payload: PermissionPayload): void {
    this.pulse(SignalType.PERMISSION, payload);
  }

  @onDispositionPresent<ListedPayload>('pendingListed')
  protected emitPendingListed(payload: ListedPayload): void {
    this.pulse(SignalType.LISTED, payload);
  }

  @onDispositionPresent<SyncedPayload>('pendingSynced')
  protected emitPendingSynced(payload: SyncedPayload): void {
    this.pulse(SignalType.SYNCED, payload);
  }

  @onDispositionPresent<UpsertedPayload>('pendingUpserted')
  protected emitPendingUpserted(payload: UpsertedPayload): void {
    this.pulse(SignalType.UPSERTED, payload);
  }

  @onDispositionPresent<RemovedPayload>('pendingRemoved')
  protected emitPendingRemoved(payload: RemovedPayload): void {
    this.pulse(SignalType.REMOVED, payload);
  }

  @onDispositionPresent<ChangedPayload>('pendingChanged')
  protected emitPendingChanged(payload: ChangedPayload): void {
    this.pulse(SignalType.CHANGED, payload);
  }

  @onDispositionPresent<ErrorPayload>('pendingError')
  protected emitPendingError(payload: ErrorPayload): void {
    this.pulse(SignalType.ERROR, payload);
  }
}

export { SignalType, DataType, DEFAULT_BOOKMARKS_BODY } from './constants.mts';
export { bookmarksBodySchema };
export * from './schema.mts';
export * from './types.mts';
export * from './helpers.mts';
