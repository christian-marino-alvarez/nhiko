# Runtime (`@nhiko/capability-runtime`)

- **Kind**: Capability (`Capability<Body>`)
- **ID**: `runtime`
- **Package**: `@nhiko/capability-runtime`
- **Source Files**: `src/base.mts`, `src/schema.mts`, `src/types.mts`, `src/constants.mts`, `src/engine/index.mts`
- **Core Dependency**: `@christian-marino-alvarez/uca-core@^0.1.5`
- **Invariants**: Listeners nativos (`action.onClicked`, `runtime.onInstalled`, `runtime.onStartup`, `runtime.onUpdateAvailable`, `runtime.onMessageExternal`), `pendingUpdateVersion`, `pendingOpenByBaseUrl` (`Map<string, Promise<number | undefined>>` single-flight por `baseUrl` para evitar pestañas duplicadas ante `runtime.open-page` concurrentes, limpiado en `finally` solo si coincide la promesa activa y tolerante a fallos previos) y flag `listening` encapsulados en `WeakMap<EngineRuntime, EngineRuntimeState>` (cero campos de instancia), Single Return y `1 Handler = 1 Pulso`.
- **AIM**: Monitor and dispatch extension lifecycle events, external update checks (`requestUpdateCheck()` + `reload()`), action clicks, and page navigation

## Signal Contract (`SignalType`)
- `SignalType.ICON_CLICKED` = `"runtime.icon.clicked"`
- `SignalType.INSTALLED` = `"runtime.installed"`
- `SignalType.UPDATED` = `"runtime.updated"`
- `SignalType.OPEN_PAGE` = `"runtime.open-page"`
- `SignalType.PAGE_OPENED` = `"runtime.page-opened"`
- `SignalType.ENSURE_OFFSCREEN` = `"runtime.ensure-offscreen"`
- `SignalType.OFFSCREEN_READY` = `"runtime.offscreen-ready"`
- `SignalType.UPDATE_AVAILABLE` = `"runtime.update-available"`
- `SignalType.ERROR` = `"runtime.error"`

## Data Types (`DataType`)
- `DataType.CLICK` = `"runtime.click"`
- `DataType.INSTALL` = `"runtime.install"`
- `DataType.OPEN_PAGE` = `"runtime.open-page.request"`
- `DataType.PAGE_OPENED` = `"runtime.page-opened.result"`
- `DataType.ENSURE_OFFSCREEN` = `"runtime.ensure-offscreen.request"`
- `DataType.OFFSCREEN_READY` = `"runtime.offscreen-ready.result"`
- `DataType.UPDATE_AVAILABLE` = `"runtime.update-available.event"`
- `DataType.ERROR` = `"runtime.error.result"`

## Disposition Inputs (`inputs`)
| Signal | Handler | DataType | Schema | Description |
| :--- | :--- | :--- | :--- | :--- |
| `SignalType.OPEN_PAGE` | `handleOpenPage` | `DataType.OPEN_PAGE` | `openPageSchema` | Abre o enfoca una pestaña existente consultando por URL base (`baseUrl*`) bajo single-flight `pendingOpenByBaseUrl` (esperando cualquier apertura concurrente en curso para el mismo `baseUrl` antes de consultar/crear) para soportar query/hash sin duplicar pestañas y actualizando la URL si difiere |
| `SignalType.ENSURE_OFFSCREEN` | `handleEnsureOffscreen` | `DataType.ENSURE_OFFSCREEN` | `ensureOffscreenSchema` | Asegurar la existencia del documento offscreen con las reasons requeridas |

## Disposition Outputs (`outputs`)
| Signal | DataType | Schema | Description |
| :--- | :--- | :--- | :--- |
| `SignalType.ICON_CLICKED` | `DataType.CLICK` | `clickSchema` | Emitted when the user clicks the extension action icon |
| `SignalType.INSTALLED` | `DataType.INSTALL` | `installSchema` | Emitted upon extension initial installation |
| `SignalType.UPDATED` | `DataType.INSTALL` | `installSchema` | Emitted upon extension version update or cold browser startup (`onStartup` → `{ reason: 'startup' }`) |
| `SignalType.PAGE_OPENED` | `DataType.PAGE_OPENED` | `pageOpenedSchema` | Confirmation that requested extension page opened |
| `SignalType.OFFSCREEN_READY` | `DataType.OFFSCREEN_READY` | `offscreenReadySchema` | Emitted when offscreen document is ready/verified |
| `SignalType.UPDATE_AVAILABLE` | `DataType.UPDATE_AVAILABLE` | `updateAvailableSchema` | Emitted when Chrome detects a staged extension update (`onUpdateAvailable`) |
| `SignalType.ERROR` | `DataType.ERROR` | `errorSchema` | Emitted when a runtime operation fails |

## External Web Messaging (`chrome.runtime.onMessageExternal`)
Authorized exact origins (`https://(www.|beta.)?nhiko.{com,app,uk}` via `externally_connectable` in `manifest.json` + explicit `sender.origin` check against `AUTHORIZED_EXTERNAL_ORIGINS` in `EngineRuntime`) can send:
- `{ action: 'nhiko.check-update' }` → returns `{ installed: true, currentVersion, reason: 'update_available' | 'no_update' | 'throttled', availableVersion? }` via `pendingUpdateVersion` / `chrome.runtime.requestUpdateCheck()`
- `{ action: 'nhiko.apply-update' }` → requires an active `pendingUpdateVersion` before executing `chrome.runtime.reload()` (responds `{ reloading: true, targetVersion }` when staged, or `{ reloading: false, reason: 'no_pending_update' }` otherwise)
- `{ action: 'nhiko.open-app' }` → opens `app/pages/index.html` and responds `{ opened: true }`

## Body Schema (`bodySchema`)
- `Body`: `Record<string, never>` (`{}`)

## Schemas
- `clickSchema`: `{ tabId?: number, windowId?: number }`
- `installSchema`: `{ reason: 'install' | 'update' | 'startup', previousVersion?: string }`
- `openPageSchema`: `{ path: string }`
- `pageOpenedSchema`: `{ path: string, tabId?: number }`
- `ensureOffscreenSchema`: `{ path?: string, reasons?: string[], justification?: string }`
- `offscreenReadySchema`: `{ path: string, reasons: string[], created: boolean }`
- `externalMessageSchema`: `{ action: 'nhiko.check-update' | 'nhiko.apply-update' | 'nhiko.open-app' }`
- `updateAvailableSchema`: `{ version: string }`
- `updateCheckResponseSchema`: `{ installed: true, currentVersion: string, reason: 'update_available' | 'no_update' | 'throttled', availableVersion?: string }`
- `errorSchema`: `{ operation: string, message: string }`

