# Bookmarks (`@nhiko/capability-bookmarks`)

- **Kind**: Capability (`Capability<BookmarksBody>`)
- **ID**: `bookmarks` (Base) / `engine-bookmarks` (Engine) / `pages-bookmarks` (Pages)
- **Package**: `@nhiko/capability-bookmarks`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/helpers.mts`, `src/base.mts`, `src/engine/index.mts`, `src/pages/index.mts`
- **Scopes**: Engine (`./engine`), Pages (`./pages`), Shared (`./constants`, `./schema`, `./types`, `./helpers`) — no generic `src/index.mts`
- **Core Dependency**: `@christian-marino-alvarez/uca-core@^0.1.5`
- **AIM**: Manage optional `bookmarks` browser permission and synchronize Nhiko's saved real-estate properties with a dedicated localized bookmarks folder (`Nhiko · Mis pisos` / `Nhiko · Saved Homes` / etc. under Other Bookmarks `'2'`).

## Signal Contract (`SignalType`)
### Inputs:
- `bookmarks.check-permission`: `{ requestId? }` → checks `chrome.permissions.contains({ permissions: ['bookmarks'] })`.
- `bookmarks.request-permission`: `{ requestId? }` → in `PagesBookmarks`, calls `chrome.permissions.request({ permissions: ['bookmarks'] })`; in `EngineBookmarks`, never calls `chrome.permissions.request` and resolves `{ granted: false, canRequestInEngine: false, requestId }`.
- `bookmarks.list`: `{ language?, requestId? }` → lists bookmarks inside the dedicated Nhiko folder (or `{ granted: false, folderId: null, items: [] }` if ungranted).
- `bookmarks.sync-properties`: `{ properties?, language?, pruneOrphans?, requestId? }` → syncs supplied properties (or falls back to reading canonical `nhiko:user-data:properties` from `chrome.storage.local`) into the dedicated folder.
- `bookmarks.upsert`: `{ property: { id, title, url, portal?, zone?, price? }, language?, requestId? }` → creates or updates a single property bookmark.
- `bookmarks.remove`: `{ url?, bookmarkId?, propertyId?, language?, requestId? }` → removes matching property bookmark(s) from the dedicated folder.

### Outputs:
- `bookmarks.permission`: `{ granted, canRequestInEngine?, requestId? }`
- `bookmarks.listed`: `{ granted, folderId, items, requestId? }`
- `bookmarks.synced`: `{ granted, folderId, createdCount, updatedCount, removedCount, items, requestId? }`
- `bookmarks.upserted`: `{ granted, folderId, item, created, updated, requestId? }`
- `bookmarks.removed`: `{ granted, folderId, removedCount, removedIds, requestId? }`
- `bookmarks.changed`: `{ eventType: 'created' | 'changed' | 'removed' | 'moved' | 'permission-added' | 'permission-removed', folderId, bookmarkId?, items?, granted? }` (`EngineBookmarks` only)
- `bookmarks.error`: `{ operation, message, requestId? }`

## Body Schema (`bookmarksBodySchema`)
- `granted: boolean`
- `folderId: string | null`
- `items: BookmarkItem[]`
- `lastSyncedAt: number | null`
- Semantic nullable reactive emitter slots (`@onDispositionPresent`, zero `*EventId` counters): `pendingPermission`, `pendingListed`, `pendingSynced`, `pendingUpserted`, `pendingRemoved`, `pendingChanged`, `pendingError`.

## Invariants
1. **Pure Leaf Capability**: Zero `catalog()`, zero `Communication` dependency, zero instance fields (`WeakMap` exclusively for `EngineBookmarks` permission/bookmark listeners, `knownFolderId`, `knownBookmarkIds`, and `inFlightSyncCount` loop guard).
2. **Engine vs. Pages Permission Boundary**: `EngineBookmarks` never calls `chrome.permissions.request` (`{ granted: false, canRequestInEngine: false }`); interactive permission prompts run exclusively in `PagesBookmarks`.
3. **Graceful Ungranted Behavior**: Without `bookmarks` permission, `list`, `sync-properties`, `upsert`, and `remove` resolve cleanly with `granted: false` and empty items without throwing.
4. **Loop Guard & Scoped Observation**: `EngineBookmarks` dynamically attaches/detaches `chrome.bookmarks.onCreated`/`onChanged`/`onRemoved`/`onMoved` via `chrome.permissions.onAdded`/`onRemoved`, scopes events strictly to the dedicated Nhiko folder (`knownFolderId`/`knownBookmarkIds`), ignores self-issued mutations via `inFlightSyncCount`, and detaches all listeners in `onDenervated()` and `denervate()`.
5. **Storage Keys**: Folder ID persisted in `nhiko:bookmarks:folder-id`; fallback property collection read from canonical `nhiko:user-data:properties`.
