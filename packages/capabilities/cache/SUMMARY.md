# Cache (`@nhiko/capability-cache`)

- **Kind**: Capability (`Capability<CacheBody>`)
- **ID**: `cache` (`BaseCache`) / `pages-cache` (`PagesCache`)
- **Package**: `@nhiko/capability-cache`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/base.mts`, `src/pages/index.mts`
- **Scopes**: Base (`.`), Pages (`./pages`), Shared (`./constants`, `./schema`, `./types`) — no generic `src/index.mts`
- **Core Dependency**: `@christian-marino-alvarez/uca-core@^0.1.5`
- **AIM**: Inspect and delete arbitrary `window.caches` Cache Storage buckets without creating empty caches.

## Signal Contract (`SignalType`)
### Inputs:
- `cache.inspect`: `{ cacheName: string }` → checks `caches.has(cacheName)` before calling `caches.open(cacheName)` and returns raw `req.url` keys and entry count.
- `cache.delete`: `{ cacheName: string }` → calls `caches.delete(cacheName)` and reports whether deletion occurred.

### Outputs:
- `cache.inspected`: `{ cacheName, exists, count, keys, timestamp }`
- `cache.deleted`: `{ cacheName, deleted, timestamp }`
- `cache.error`: `{ cacheName?, operation: 'inspect' | 'delete', message, timestamp }`

## Body Schema (`cacheBodySchema`)
- Semantic nullable reactive emitter slots (`@onDispositionPresent`, zero `*EventId` counters): `pendingInspected`, `pendingDeleted`, `pendingError`.

## Invariants
1. **Pure Leaf Capability**: Zero `catalog()`, zero hardcoded cache names, zero `Communication` dependency, zero instance fields (module-level `WeakMap` exclusively for monotonic per-instance timestamps, cleaned up in `onDenervated()` and `denervate()`).
2. **Non-Creating Inspection**: `PagesCache` always calls `await caches.has(cacheName)` before `caches.open(cacheName)`, returning `{ cacheName, exists: false, count: 0, keys: [], timestamp }` for absent caches without creating an empty bucket.
3. **Sibling Slot Clearing & Monotonic Timestamps**: Every disposition commit clears sibling `pending*` slots and carries a strictly monotonic `timestamp` so `@onDispositionPresent` fires reliably for every operation.
