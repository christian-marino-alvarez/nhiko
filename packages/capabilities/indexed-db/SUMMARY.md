# IndexedDB (`@nhiko/capability-indexed-db`)

- **Kind**: Capability (`Capability<IndexedDbBody>`)
- **ID**: `indexed-db` (`BaseIndexedDb`) / `pages-indexed-db` (`PagesIndexedDb`)
- **Package**: `@nhiko/capability-indexed-db`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/base.mts`, `src/pages/index.mts`
- **Scopes**: Base (`.`), Pages (`./pages`), Shared (`./constants`, `./schema`, `./types`) — no generic `src/index.mts`
- **Core Dependency**: `@christian-marino-alvarez/uca-core@^0.1.5`
- **AIM**: Inspect and delete arbitrary `window.indexedDB` databases without creating empty databases or hanging on blocked connections.

## Signal Contract (`SignalType`)
### Inputs:
- `indexed-db.inspect`: `{ dbName: string, storeNames?: string[] }` → checks `indexedDB.databases()` first (when available), opens the database without a version number if present, counts requested `storeNames` (or all `db.objectStoreNames` if omitted), and always closes the handle in `finally`.
- `indexed-db.delete`: `{ dbName: string }` → calls `indexedDB.deleteDatabase(dbName)` with `onsuccess`, `onerror`, and `onblocked` wired so blocked deletions resolve cleanly without hanging.

### Outputs:
- `indexed-db.inspected`: `{ dbName, exists, storeCounts, timestamp }`
- `indexed-db.deleted`: `{ dbName, deleted, blocked?, timestamp }`
- `indexed-db.error`: `{ dbName?, operation: 'inspect' | 'delete', message, timestamp }`

## Body Schema (`indexedDbBodySchema`)
- Semantic nullable reactive emitter slots (`@onDispositionPresent`, zero `*EventId` counters): `pendingInspected`, `pendingDeleted`, `pendingError`.

## Invariants
1. **Pure Leaf Capability**: Zero `catalog()`, zero hardcoded database names, zero `Communication` dependency, zero instance fields (module-level `WeakMap` exclusively for monotonic per-instance timestamps, cleaned up in `onDenervated()` and `denervate()`).
2. **Non-Creating Inspection**: `PagesIndexedDb` checks `indexedDB.databases()` before opening, opens via `indexedDB.open(dbName)` without a version number, aborts any accidental `oldVersion === 0` upgrade, and always calls `db.close()` inside `finally`.
3. **Blocked-Safe Deletion**: `indexedDB.deleteDatabase(dbName)` handles `onblocked` (`{ dbName, deleted: false, blocked: true, timestamp }`), `onsuccess` (`{ dbName, deleted: true, timestamp }`), and `onerror`.
4. **Sibling Slot Clearing & Monotonic Timestamps**: Every disposition commit clears sibling `pending*` slots and carries a strictly monotonic `timestamp` so `@onDispositionPresent` fires reliably for every operation.
