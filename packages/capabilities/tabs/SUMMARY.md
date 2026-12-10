# Tabs (`@nhiko/capability-tabs`)

- **Kind**: Capability (`Capability<TabsBody>`)
- **ID**: `tabs` / `engine-tabs` (Engine) / `offscreen-tabs` (Offscreen) / `pages-tabs` (Pages) / `shard-tabs` (Shard)
- **Package**: `@nhiko/capability-tabs`
- **Source Files**: `src/base.mts`, `src/schema.mts`, `src/types.mts`, `src/constants.mts`, `src/engine/index.mts`, `src/engine/offscreen.mts`, `src/pages/index.mts`
- **Core Dependency**: `@christian-marino-alvarez/uca-core@^0.1.5`
- **AIM**: Facade reactivo de la API chrome.tabs para gestión y observación de pestañas del navegador en extensiones

## Signal Contract (`SignalType`)

### Comandos de Entrada (Inputs):
- `SignalType.CREATE` = `"tabs.create"`: Crear pestaña (`chrome.tabs.create`)
- `SignalType.GET` = `"tabs.get"`: Obtener pestaña por ID (`chrome.tabs.get`)
- `SignalType.GET_CURRENT` = `"tabs.get-current"`: Obtener pestaña del script actual (`chrome.tabs.getCurrent`)
- `SignalType.QUERY` = `"tabs.query"`: Consultar pestañas coincidentes (`chrome.tabs.query`)
- `SignalType.UPDATE` = `"tabs.update"`: Actualizar propiedades de pestaña (`chrome.tabs.update`)
- `SignalType.REMOVE` = `"tabs.remove"`: Cerrar pestañas (`chrome.tabs.remove`)
- `SignalType.RELOAD` = `"tabs.reload"`: Recargar pestaña (`chrome.tabs.reload`)
- `SignalType.DUPLICATE` = `"tabs.duplicate"`: Duplicar pestaña (`chrome.tabs.duplicate`)
- `SignalType.HIGHLIGHT` = `"tabs.highlight"`: Resaltar pestañas (`chrome.tabs.highlight`)
- `SignalType.MOVE` = `"tabs.move"`: Mover pestañas (`chrome.tabs.move`)
- `SignalType.GO_BACK` = `"tabs.go-back"`: Retroceder en historial (`chrome.tabs.goBack`)
- `SignalType.GO_FORWARD` = `"tabs.go-forward"`: Avanzar en historial (`chrome.tabs.goForward`)
- `SignalType.DISCARD` = `"tabs.discard"`: Descartar pestaña para liberar RAM (`chrome.tabs.discard`)
- `SignalType.GROUP` = `"tabs.group"`: Agrupar pestañas (`chrome.tabs.group`)
- `SignalType.UNGROUP` = `"tabs.ungroup"`: Desagrupar pestañas (`chrome.tabs.ungroup`)
- `SignalType.CAPTURE_VISIBLE` = `"tabs.capture-visible"`: Capturar pestaña visible (`chrome.tabs.captureVisibleTab`) activando previamente la pestaña `http(s)` objetivo y enfocando su ventana cuando llega `tabId` en segundo plano, con timeout acotado de `3000 ms` por intento (`TABS_CAPTURE_VISIBLE_TIMEOUT_MS`, sobrescribible vía `timeoutMs` opcional `<= 30000` en `captureVisibleTabSchema`), reintento acotado (`250 ms` / `450 ms` + foco de ventana) ante errores transitorios (`Tabs cannot be edited right now`, `image readback failed`, `Failed to capture tab`, `captureVisibleTab timed out`, `Cannot access contents of url ""`) —garantizando emisión de `tabs.error` cuando se agotan los intentos sin prometer fugas ni rechazos sin capturar— y redimensionado automático en Service Worker vía `createImageBitmap` + `OffscreenCanvas` a lado máximo `768 px` (`TABS_CAPTURE_VISIBLE_MAX_DIMENSION`, JPEG `<= 0.55`) para reducir tokens de visión e IPC en pantallas Retina/4K
- `SignalType.SEARCH` = `"tabs.search"`: Buscar con el buscador por defecto del navegador (`chrome.search.query`) en `NEW_TAB`, `CURRENT_TAB`, `NEW_WINDOW` o `tabId` específico (activando la pestaña y enfocando su ventana cuando recibe `tabId`)

### Respuestas a Comandos (Outputs):
- `SignalType.CREATED` = `"tabs.created"`: Pestaña creada (`tabSchema`)
- `SignalType.GOT` = `"tabs.got"`: Pestaña obtenida (`tabSchema`)
- `SignalType.CURRENT` = `"tabs.current"`: Pestaña actual (`tabSchema.nullable()`)
- `SignalType.QUERIED` = `"tabs.queried"`: Pestañas consultadas (`Tab[]`)
- `SignalType.UPDATED` = `"tabs.updated"`: Pestaña modificada (`tabSchema`)
- `SignalType.REMOVED` = `"tabs.removed"`: Confirmación de cierre (`tabRemovedResultSchema`)
- `SignalType.RELOADED` = `"tabs.reloaded"`: Confirmación de recarga (`tabReloadedResultSchema`)
- `SignalType.DUPLICATED` = `"tabs.duplicated"`: Pestaña duplicada (`tabSchema`)
- `SignalType.HIGHLIGHTED` = `"tabs.highlighted"`: Confirmación de resaltado (`tabHighlightedResultSchema`)
- `SignalType.MOVED` = `"tabs.moved"`: Confirmación de movimiento (`tabSchema | tabSchema[]`)
- `SignalType.WENT_BACK` = `"tabs.went-back"`: Confirmación de navegación atrás (`tabNavigatedHistoryResultSchema`)
- `SignalType.WENT_FORWARD` = `"tabs.went-forward"`: Confirmación de navegación adelante (`tabNavigatedHistoryResultSchema`)
- `SignalType.DISCARDED` = `"tabs.discarded"`: Confirmación de descarte (`tabSchema.nullable()`)
- `SignalType.GROUPED` = `"tabs.grouped"`: Confirmación de agrupación (`tabGroupedResultSchema`)
- `SignalType.UNGROUPED` = `"tabs.ungrouped"`: Confirmación de desagrupación (`tabUngroupedResultSchema`)
- `SignalType.CAPTURED_VISIBLE` = `"tabs.captured-visible"`: Captura visual de pestaña visible (`capturedVisibleTabResultSchema`)
- `SignalType.SEARCHED` = `"tabs.searched"`: Confirmación de búsqueda en buscador por defecto (`tabSearchedResultSchema`)
- `SignalType.ERROR` = `"tabs.error"`: Error en operación (`tabsErrorSchema`)

### Eventos Nativos del Navegador (Outputs):
- `SignalType.ON_CREATED` = `"tabs.on-created"`: `chrome.tabs.onCreated`
- `SignalType.ON_UPDATED` = `"tabs.on-updated"`: `chrome.tabs.onUpdated`
- `SignalType.ON_MOVED` = `"tabs.on-moved"`: `chrome.tabs.onMoved`
- `SignalType.ON_ACTIVATED` = `"tabs.on-activated"`: `chrome.tabs.onActivated`
- `SignalType.ON_HIGHLIGHTED` = `"tabs.on-highlighted"`: `chrome.tabs.onHighlighted`
- `SignalType.ON_DETACHED` = `"tabs.on-detached"`: `chrome.tabs.onDetached`
- `SignalType.ON_ATTACHED` = `"tabs.on-attached"`: `chrome.tabs.onAttached`
- `SignalType.ON_REMOVED` = `"tabs.on-removed"`: `chrome.tabs.onRemoved`
- `SignalType.ON_REPLACED` = `"tabs.on-replaced"`: `chrome.tabs.onReplaced`

## Disposition Inputs (`inputs` en Engine)
| Signal | Handler | DataType | Schema | Description |
| :--- | :--- | :--- | :--- | :--- |
| `SignalType.CREATE` | `handleCreate` | `DataType.CREATE_PAYLOAD` | `createTabSchema` | Crear nueva pestaña (`chrome.tabs.create`) |
| `SignalType.GET` | `handleGet` | `DataType.GET_PAYLOAD` | `getTabSchema` | Obtener pestaña por tabId (`chrome.tabs.get`) |
| `SignalType.GET_CURRENT` | `handleGetCurrent` | `DataType.GET_CURRENT_PAYLOAD` | `getCurrentTabSchema` | Obtener pestaña del script actual (`chrome.tabs.getCurrent`) |
| `SignalType.QUERY` | `handleQuery` | `DataType.QUERY_PAYLOAD` | `queryTabSchema` | Consultar pestañas coincidentes (`chrome.tabs.query`) |
| `SignalType.UPDATE` | `handleUpdate` | `DataType.UPDATE_PAYLOAD` | `updateTabSchema` | Modificar propiedades de pestaña (`chrome.tabs.update`) |
| `SignalType.REMOVE` | `handleRemove` | `DataType.REMOVE_PAYLOAD` | `removeTabSchema` | Cerrar una o varias pestañas (`chrome.tabs.remove`) |
| `SignalType.RELOAD` | `handleReload` | `DataType.RELOAD_PAYLOAD` | `reloadTabSchema` | Recargar una pestaña (`chrome.tabs.reload`) |
| `SignalType.DUPLICATE` | `handleDuplicate` | `DataType.DUPLICATE_PAYLOAD` | `duplicateTabSchema` | Duplicar una pestaña (`chrome.tabs.duplicate`) |
| `SignalType.HIGHLIGHT` | `handleHighlight` | `DataType.HIGHLIGHT_PAYLOAD` | `highlightTabSchema` | Resaltar pestañas especificadas (`chrome.tabs.highlight`) |
| `SignalType.MOVE` | `handleMove` | `DataType.MOVE_PAYLOAD` | `moveTabSchema` | Mover pestañas a otra posición o ventana (`chrome.tabs.move`) |
| `SignalType.GO_BACK` | `handleGoBack` | `DataType.GO_BACK_PAYLOAD` | `goBackTabSchema` | Retroceder en historial (`chrome.tabs.goBack`) |
| `SignalType.GO_FORWARD` | `handleGoForward` | `DataType.GO_FORWARD_PAYLOAD` | `goForwardTabSchema` | Avanzar en historial (`chrome.tabs.goForward`) |
| `SignalType.DISCARD` | `handleDiscard` | `DataType.DISCARD_PAYLOAD` | `discardTabSchema` | Descartar pestaña (`chrome.tabs.discard`) |
| `SignalType.GROUP` | `handleGroup` | `DataType.GROUP_PAYLOAD` | `groupTabSchema` | Agrupar pestañas (`chrome.tabs.group`) |
| `SignalType.UNGROUP` | `handleUngroup` | `DataType.UNGROUP_PAYLOAD` | `ungroupTabSchema` | Desagrupar pestañas (`chrome.tabs.ungroup`) |
| `SignalType.CAPTURE_VISIBLE` | `handleCaptureVisible` | `DataType.CAPTURE_VISIBLE_PAYLOAD` | `captureVisibleTabSchema` | Capturar área visible de pestaña (`chrome.tabs.captureVisibleTab`) |

## Body Schema (`TabsBody`)
- `Body`: `Record<string, never>` (`{}`) (Pure stateless facade capability)

## Invariantes UCA Implementadas
1. **Pure Facade Pattern**: Facade reactivo 1:1 de `chrome.tabs`, sin gestión de estado interno en disposition.
2. **Single Pulse per Handler (`1 handler = 1 pulse`)**: Cero emisiones duales (`updateDisposition` + `pulse`). Cada comando o evento emite exactamente un pulso (`SignalType.*` o `SignalType.ERROR`).
3. **Single Return**: Todos los métodos y handlers implementan Positive Branching con exactamente un único punto de retorno (`return`) al final.
4. **Lifecycle Hooks & Cleanup**: Registro de eventos nativos en `onInnervated()` vía listeners encapsulados en `WeakMap` (`start()`, cero campos de instancia) y desvinculación limpia en `denervate()` (`stop()`) para evitar memory leaks.
