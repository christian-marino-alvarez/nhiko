# Storage (`@nhiko/capability-storage`)

- **Kind**: Capability (`Capability<StorageBody>`)
- **ID**: `storage` (Base) / `engine-storage` (Engine) / `offscreen-storage` (Offscreen) / `page-storage` (Pages) / `shard-storage` (Shard)
- **Package**: `@nhiko/capability-storage`
- **Source Files**: `src/base.mts`, `src/constants.mts`, `src/types.mts`, `src/schema.mts`, `src/facade.mts`, `src/index.mts`, `src/engine/index.mts`, `src/engine/offscreen.mts`, `src/pages/index.mts`
- **Core Dependency**: `@christian-marino-alvarez/uca-core@^0.1.5`
- **AIM**: Persistir y consultar datos en almacenamiento local con soporte reactivo y fachada unificada (`StorageFacade`), operando de forma transparente sobre `chrome.storage.local` en todos los contextos de Chrome MV3 (Service Worker, Offscreen, Pages, Shards) con fallback automático a `window.localStorage` o `Map` en memoria para entornos de prueba o mock

## Signal Contract (`SignalType`)
- `SignalType.GET` = `"storage.get"`
- `SignalType.SET` = `"storage.set"`
- `SignalType.REMOVE` = `"storage.remove"`
- `SignalType.CLEAR` = `"storage.clear"`
- `SignalType.GOT` = `"storage.got"`
- `SignalType.SET_COMPLETED` = `"storage.set-completed"`
- `SignalType.REMOVED` = `"storage.removed"`
- `SignalType.CLEARED` = `"storage.cleared"`
- `SignalType.CHANGED` = `"storage.changed"`
- `SignalType.ERROR` = `"storage.error"`

## Data Types (`DataType`)
- `DataType.BODY` = `"storage.body"`
- `DataType.GET` = `"storage.get.payload"`
- `DataType.SET` = `"storage.set.payload"`
- `DataType.REMOVE` = `"storage.remove.payload"`
- `DataType.CLEAR` = `"storage.clear.payload"`
- `DataType.GOT` = `"storage.got.payload"`
- `DataType.SET_COMPLETED` = `"storage.set-completed.payload"`
- `DataType.REMOVED` = `"storage.removed.payload"`
- `DataType.CLEARED` = `"storage.cleared.payload"`
- `DataType.CHANGED` = `"storage.changed.payload"`
- `DataType.ERROR` = `"storage.error.payload"`

## Disposition Inputs (`inputs`)
| Signal | Handler | DataType | Schema | Description |
| :--- | :--- | :--- | :--- | :--- |
| `SignalType.GET` | `handleGet` | `DataType.GET` | `getPayloadSchema` | Obtener un valor, múltiples valores o todas las entradas (`{ all: true, area?: 'local' | 'session' }`) de almacenamiento (`local` por defecto, o lectura completa de `session` para inspección) |
| `SignalType.SET` | `handleSet` | `DataType.SET` | `setPayloadSchema` | Guardar un valor o múltiples entradas en almacenamiento local |
| `SignalType.REMOVE` | `handleRemove` | `DataType.REMOVE` | `removePayloadSchema` | Eliminar una clave o conjunto de claves de almacenamiento local |
| `SignalType.CLEAR` | `handleClear` | `DataType.CLEAR` | `clearPayloadSchema` | Limpiar todo el contenido de almacenamiento local |

## Disposition Outputs (`outputs`)
| Signal | DataType | Schema | Description |
| :--- | :--- | :--- | :--- |
| `SignalType.GOT` | `DataType.GOT` | `gotPayloadSchema` | Resultado de la lectura de almacenamiento (`key`/`value`, `entries`, o `entries` + `all: true` + `area?: 'local' | 'session'` + `timestamp` cuando se solicita `all: true`) |
| `SignalType.SET_COMPLETED` | `DataType.SET_COMPLETED` | `setCompletedPayloadSchema` | Confirmación de persistencia completada en almacenamiento local con timestamp |
| `SignalType.REMOVED` | `DataType.REMOVED` | `removedPayloadSchema` | Confirmación de eliminación de claves en almacenamiento local |
| `SignalType.CLEARED` | `DataType.CLEARED` | `clearedPayloadSchema` | Confirmación de vaciado total de almacenamiento local |
| `SignalType.CHANGED` | `DataType.CHANGED` | `changedPayloadSchema` | Notificación reactiva de cambio en clave o valor de almacenamiento local (`key`, `oldValue`, `newValue`, `areaName: 'local'`) |
| `SignalType.ERROR` | `DataType.ERROR` | `errorPayloadSchema` | Notificación de error durante una operación de almacenamiento |

## Body Schema (`bodySchema`)
- `Body`: `Record<string, never>` (`{}`) (Pure stateless facade capability)

## Invariantes UCA Implementadas
1. **Pure Facade Pattern**: Facade reactivo y asíncrono tipado unificado (`StorageFacade`) sobre `chrome.storage.local` (con fallback a `localStorage` y en memoria) sin estado acoplado en disposition body.
2. **Single Pulse per Handler (`1 handler = 1 pulse`)**: Cero pulsos duales. Cada comando emite exactamente un pulso (`GOT`, `SET_COMPLETED`, `REMOVED`, `CLEARED` o `ERROR`). En eventos de cambio reactivo (`onStorageChanged`), emite exactamente una señal `SignalType.CHANGED` con los cambios atómicos.
3. **Single Return**: Todos los métodos de `BaseStorage` y `StorageFacade` (`handleGet`, `handleSet`, `handleRemove`, `handleClear`, `get`, `getMultiple`, `set`, `setMultiple`, `remove`, `clear`, `has`, `onChanged`, `start`, `stop`) siguen **Positive Branching** con un único punto de retorno al final.
4. **Lifecycle Hooks & Cleanup**: Suscripción reactiva encapsulada en `WeakMap` (cero campos de instancia en la Capability) en `onInnervated()` (`start()`) y desvinculación limpia en `denervate()` / `onDenervated()` (`stop()`) para garantizar simetría de ciclo de vida sin memory leaks.

## Facade API (`StorageFacade` / standalone functions)
Provee acceso directo asíncrono tipado sin necesidad de emitir señales:
- `storage.get<T>(key, defaultValue?)`: Obtiene un valor tipado.
- `storage.getMultiple<T>(keys)`: Obtiene múltiples valores en un diccionario parcial.
- `storage.getAll<T>(area?: 'local' | 'session')`: Obtiene todas las entradas de almacenamiento (`local` por defecto vía `chrome.storage.local.get(null)` con fallback a `window.localStorage` y memoria; `session` vía `chrome.storage.session.get(null)` con fallback seguro a `{}`).
- `storage.set<T>(key, value)`: Persiste una clave/valor.
- `storage.setMultiple(entries)`: Persiste múltiples pares clave/valor atómicamente.
- `storage.remove(keyOrKeys)`: Elimina una o más claves.
- `storage.clear()`: Limpia todo el almacenamiento local.
- `storage.has(key)`: Comprueba la existencia de una clave.
- `storage.onChanged(callback)`: Suscripción a cambios reactivos (`StorageChanges`).
- Funciones de conveniencia: `storageGet`, `storageSet`, `storageRemove`, `storageClear`, `storageHas`, `storageWatch`.

