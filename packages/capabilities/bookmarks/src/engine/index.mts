import type { Disposition } from '@christian-marino-alvarez/uca-core';
import { Bookmarks } from '../base.mts';
import {
  BOOKMARKS_PERMISSION_NAME,
  DEFAULT_BOOKMARKS_BODY,
  ENGINE_BOOKMARKS_CAPABILITY_ID,
} from '../constants.mts';
import { buildClearedBookmarksPendingSlotsPatch } from '../helpers.mts';
import type { BookmarkItem, BookmarksBody, ChangedPayload, PermissionPayload } from '../types.mts';

interface BookmarksRuntimeState {
  listeningPermissions: boolean;
  listeningBookmarks: boolean;
  inFlightSyncCount: number;
  knownFolderId: string | null;
  knownBookmarkIds: Set<string>;
  onPermissionAdded: (permissions: chrome.permissions.Permissions) => void;
  onPermissionRemoved: (permissions: chrome.permissions.Permissions) => void;
  onBookmarkCreated: (id: string, bookmark: chrome.bookmarks.BookmarkTreeNode) => void;
  onBookmarkChanged: (id: string, changeInfo: { title: string; url?: string }) => void;
  onBookmarkRemoved: (
    id: string,
    removeInfo: { parentId: string; index: number; node: chrome.bookmarks.BookmarkTreeNode },
  ) => void;
  onBookmarkMoved: (
    id: string,
    moveInfo: { parentId: string; index: number; oldParentId: string; oldIndex: number },
  ) => void;
}

const BOOKMARKS_RUNTIME_STATE = new WeakMap<EngineBookmarks, BookmarksRuntimeState>();

/** Engine-scoped Bookmarks capability observing permission and folder changes without prompting. */
export class EngineBookmarks extends Bookmarks {
  public static override readonly __ID__: string = ENGINE_BOOKMARKS_CAPABILITY_ID;
  public static override readonly AIM: string =
    'Background browser bookmarks sync and folder change observation for Engine Service Worker';

  public static override disposition: Disposition<BookmarksBody> = {
    ...Bookmarks.disposition,
    aim: {
      description: EngineBookmarks.AIM,
      body: { ...DEFAULT_BOOKMARKS_BODY, items: [] },
    },
  };

  public constructor(id: string = EngineBookmarks.__ID__) {
    super(id);
  }

  protected override onInnervated(): void {
    this.attachPermissionListeners();
    void this.bootstrapBookmarksBridge();
  }

  protected override onDenervated(): void {
    this.detachAllListeners();
  }

  public override denervate(): void {
    this.detachAllListeners();
    super.denervate();
  }

  protected override async resolveRequestPermission(
    requestId?: string,
  ): Promise<PermissionPayload> {
    const payload: PermissionPayload = {
      granted: false,
      canRequestInEngine: false,
      requestId,
    };
    return payload;
  }

  protected override beginMutation(): void {
    const rt = this.getRuntime();
    rt.inFlightSyncCount += 1;
  }

  protected override endMutation(): void {
    const rt = this.getRuntime();
    rt.inFlightSyncCount = Math.max(0, rt.inFlightSyncCount - 1);
  }

  protected override onBookmarksStateUpdated(
    granted: boolean,
    folderId: string | null,
    items: BookmarkItem[],
  ): void {
    const rt = this.getRuntime();
    const itemIds = items.map((item) => item.id);
    rt.knownFolderId = folderId;
    rt.knownBookmarkIds = new Set(itemIds);
    if (granted) {
      this.attachBookmarkListeners();
    } else {
      this.detachBookmarkListeners();
    }
  }

  private getRuntime(): BookmarksRuntimeState {
    let rt = BOOKMARKS_RUNTIME_STATE.get(this);
    if (!rt) {
      rt = {
        listeningPermissions: false,
        listeningBookmarks: false,
        inFlightSyncCount: 0,
        knownFolderId: null,
        knownBookmarkIds: new Set<string>(),
        onPermissionAdded: (permissions): void => {
          this.handlePermissionAdded(permissions);
        },
        onPermissionRemoved: (permissions): void => {
          this.handlePermissionRemoved(permissions);
        },
        onBookmarkCreated: (id, bookmark): void => {
          this.handleBookmarkCreated(id, bookmark);
        },
        onBookmarkChanged: (id): void => {
          this.handleBookmarkChanged(id);
        },
        onBookmarkRemoved: (id, removeInfo): void => {
          this.handleBookmarkRemoved(id, removeInfo);
        },
        onBookmarkMoved: (id, moveInfo): void => {
          this.handleBookmarkMoved(id, moveInfo);
        },
      };
      BOOKMARKS_RUNTIME_STATE.set(this, rt);
    }
    return rt;
  }

  private attachPermissionListeners(): void {
    const rt = this.getRuntime();
    if (!rt.listeningPermissions && typeof chrome !== 'undefined' && chrome.permissions?.onAdded) {
      chrome.permissions.onAdded.addListener(rt.onPermissionAdded);
      chrome.permissions.onRemoved?.addListener(rt.onPermissionRemoved);
      rt.listeningPermissions = true;
    }
  }

  private detachPermissionListeners(): void {
    const rt = BOOKMARKS_RUNTIME_STATE.get(this);
    if (rt?.listeningPermissions && typeof chrome !== 'undefined' && chrome.permissions?.onAdded) {
      chrome.permissions.onAdded.removeListener(rt.onPermissionAdded);
      chrome.permissions.onRemoved?.removeListener(rt.onPermissionRemoved);
      rt.listeningPermissions = false;
    }
  }

  private attachBookmarkListeners(): void {
    const rt = this.getRuntime();
    if (!rt.listeningBookmarks && typeof chrome !== 'undefined' && chrome.bookmarks?.onCreated) {
      chrome.bookmarks.onCreated.addListener(rt.onBookmarkCreated);
      chrome.bookmarks.onChanged?.addListener(rt.onBookmarkChanged);
      chrome.bookmarks.onRemoved?.addListener(rt.onBookmarkRemoved);
      chrome.bookmarks.onMoved?.addListener(rt.onBookmarkMoved);
      rt.listeningBookmarks = true;
    }
  }

  private detachBookmarkListeners(): void {
    const rt = BOOKMARKS_RUNTIME_STATE.get(this);
    if (rt?.listeningBookmarks && typeof chrome !== 'undefined' && chrome.bookmarks?.onCreated) {
      chrome.bookmarks.onCreated.removeListener(rt.onBookmarkCreated);
      chrome.bookmarks.onChanged?.removeListener(rt.onBookmarkChanged);
      chrome.bookmarks.onRemoved?.removeListener(rt.onBookmarkRemoved);
      chrome.bookmarks.onMoved?.removeListener(rt.onBookmarkMoved);
      rt.listeningBookmarks = false;
    }
  }

  private detachAllListeners(): void {
    this.detachBookmarkListeners();
    this.detachPermissionListeners();
  }

  private async bootstrapBookmarksBridge(): Promise<void> {
    try {
      const granted = await this.hasBookmarksPermission();
      const canRead = granted && this.hasBookmarksApi();
      const folderId = canRead ? await this.resolveOrCreateFolderId(undefined, false) : null;
      const items = canRead ? await this.listFolderItems(folderId) : [];
      this.onBookmarksStateUpdated(granted, folderId, items);
      this.updateDisposition({
        granted,
        folderId,
        items,
      });
    } catch {
      this.onBookmarksStateUpdated(false, null, []);
    }
  }

  private includesBookmarksPermission(permissions: chrome.permissions.Permissions): boolean {
    const list = permissions.permissions ?? [];
    const included = list.includes(BOOKMARKS_PERMISSION_NAME);
    return included;
  }

  private handlePermissionAdded(permissions: chrome.permissions.Permissions): void {
    if (this.includesBookmarksPermission(permissions)) {
      void this.syncOnPermissionGranted();
    }
  }

  private handlePermissionRemoved(permissions: chrome.permissions.Permissions): void {
    if (this.includesBookmarksPermission(permissions)) {
      const clearPatch = buildClearedBookmarksPendingSlotsPatch();
      this.onBookmarksStateUpdated(false, null, []);
      const pendingChanged: ChangedPayload = {
        eventType: 'permission-removed',
        folderId: null,
        items: [],
        granted: false,
      };
      this.updateDisposition({
        ...clearPatch,
        granted: false,
        folderId: null,
        items: [],
        pendingChanged,
      });
    }
  }

  private async syncOnPermissionGranted(): Promise<void> {
    const folderId = this.hasBookmarksApi()
      ? await this.resolveOrCreateFolderId(undefined, false)
      : null;
    const items = this.hasBookmarksApi() ? await this.listFolderItems(folderId) : [];
    const clearPatch = buildClearedBookmarksPendingSlotsPatch();
    this.onBookmarksStateUpdated(true, folderId, items);
    const pendingChanged: ChangedPayload = {
      eventType: 'permission-added',
      folderId,
      items,
      granted: true,
    };
    this.updateDisposition({
      ...clearPatch,
      granted: true,
      folderId,
      items,
      pendingChanged,
    });
  }

  private handleBookmarkCreated(id: string, bookmark: chrome.bookmarks.BookmarkTreeNode): void {
    const rt = this.getRuntime();
    const inTargetFolder =
      rt.knownFolderId !== null &&
      bookmark.parentId === rt.knownFolderId &&
      typeof bookmark.url === 'string';
    if (rt.inFlightSyncCount === 0 && inTargetFolder) {
      void this.publishExternalBookmarkChange('created', id);
    }
  }

  private handleBookmarkChanged(id: string): void {
    const rt = this.getRuntime();
    if (rt.inFlightSyncCount === 0 && rt.knownBookmarkIds.has(id)) {
      void this.publishExternalBookmarkChange('changed', id);
    }
  }

  private handleBookmarkRemoved(
    id: string,
    removeInfo: { parentId: string },
  ): void {
    const rt = this.getRuntime();
    const isFolderDeleted = rt.knownFolderId !== null && id === rt.knownFolderId;
    const isChildRemoved =
      rt.knownFolderId !== null &&
      (removeInfo.parentId === rt.knownFolderId || rt.knownBookmarkIds.has(id));
    if (rt.inFlightSyncCount === 0 && (isFolderDeleted || isChildRemoved)) {
      void this.processBookmarkRemoved(id, isFolderDeleted);
    }
  }

  private handleBookmarkMoved(
    id: string,
    moveInfo: { parentId: string; oldParentId: string },
  ): void {
    const rt = this.getRuntime();
    const touchesFolder =
      rt.knownFolderId !== null &&
      (moveInfo.parentId === rt.knownFolderId || moveInfo.oldParentId === rt.knownFolderId);
    if (rt.inFlightSyncCount === 0 && touchesFolder) {
      void this.publishExternalBookmarkChange('moved', id);
    }
  }

  private async processBookmarkRemoved(id: string, isFolderDeleted: boolean): Promise<void> {
    if (isFolderDeleted) {
      const clearPatch = buildClearedBookmarksPendingSlotsPatch();
      await this.persistFolderId(null);
      this.onBookmarksStateUpdated(true, null, []);
      const pendingChanged: ChangedPayload = {
        eventType: 'removed',
        folderId: null,
        bookmarkId: id,
        items: [],
      };
      this.updateDisposition({
        ...clearPatch,
        folderId: null,
        items: [],
        pendingChanged,
      });
    } else {
      await this.publishExternalBookmarkChange('removed', id);
    }
  }

  private async publishExternalBookmarkChange(
    eventType: ChangedPayload['eventType'],
    bookmarkId: string,
  ): Promise<void> {
    const rt = this.getRuntime();
    const folderId = rt.knownFolderId;
    const items = await this.listFolderItems(folderId);
    const clearPatch = buildClearedBookmarksPendingSlotsPatch();
    this.onBookmarksStateUpdated(true, folderId, items);
    const pendingChanged: ChangedPayload = {
      eventType,
      folderId,
      bookmarkId,
      items,
    };
    this.updateDisposition({
      ...clearPatch,
      granted: true,
      folderId,
      items,
      pendingChanged,
    });
  }
}

export { SignalType, DataType } from '../constants.mts';
export * from '../schema.mts';
export * from '../types.mts';
export * from '../helpers.mts';
