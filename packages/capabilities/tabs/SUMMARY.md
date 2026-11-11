# Tabs (`@nhiko/capability-tabs`)

- **Kind**: Capability (`Capability<Body>`)
- **ID**: `tabs` / `engine-tabs` (Engine) / `offscreen-tabs` (Offscreen) / `pages-tabs` (Pages) / `shard-tabs` (Shard)
- **Package**: `@nhiko/capability-tabs`
- **Source Files**: `src/index.mts`, `src/schema.mts`, `src/types.mts`, `src/constants.mts`, `src/engine/index.mts`, `src/engine/offscreen.mts`, `src/pages/index.mts`, `src/shard/index.mts`
- **Core Dependency**: `@christian-marino-alvarez/uca-core@^0.1.3`
- **AIM**: Gestionar las pestañas del navegador, navegación web, capturas de pantalla y extracción del DOM accesible

## Signal Contract (`SignalType`)
- `SignalType.OPEN` = `"tabs.open"`
- `SignalType.NAVIGATE` = `"tabs.navigate"`
- `SignalType.GET_CURRENT` = `"tabs.get-current"`
- `SignalType.GO_BACK` = `"tabs.go-back"`
- `SignalType.GO_FORWARD` = `"tabs.go-forward"`
- `SignalType.RELOAD` = `"tabs.reload"`
- `SignalType.CLOSE` = `"tabs.close"`
- `SignalType.CAPTURE` = `"tabs.capture"`
- `SignalType.EXTRACT_DOM` = `"tabs.extract-dom"`
- `SignalType.SCROLL` = `"tabs.scroll"`
- `SignalType.FOCUS` = `"tabs.focus"`
- `SignalType.OPEN_WINDOW` = `"tabs.open-window"`
- `SignalType.QUERY` = `"tabs.query"`
- `SignalType.QUERY_WINDOWS` = `"tabs.query-windows"`

- `SignalType.OPENED` = `"tabs.opened"`
- `SignalType.NAVIGATED` = `"tabs.navigated"`
- `SignalType.CURRENT` = `"tabs.current"`
- `SignalType.UPDATED` = `"tabs.updated"`
- `SignalType.CLOSED` = `"tabs.closed"`
- `SignalType.CAPTURED` = `"tabs.captured"`
- `SignalType.DOM_EXTRACTED` = `"tabs.dom-extracted"`
- `SignalType.SCROLLED` = `"tabs.scrolled"`
- `SignalType.FOCUSED` = `"tabs.focused"`
- `SignalType.WINDOW_OPENED` = `"tabs.window-opened"`
- `SignalType.QUERIED` = `"tabs.queried"`
- `SignalType.WINDOWS_QUERIED` = `"tabs.windows-queried"`
- `SignalType.ERROR` = `"tabs.error"`

## Data Types (`DataType`)
- `DataType.OPEN` = `"tabs.open.request"`
- `DataType.NAVIGATE` = `"tabs.navigate.request"`
- `DataType.GET_CURRENT` = `"tabs.get-current.request"`
- `DataType.GO_BACK` = `"tabs.go-back.request"`
- `DataType.GO_FORWARD` = `"tabs.go-forward.request"`
- `DataType.RELOAD` = `"tabs.reload.request"`
- `DataType.CLOSE` = `"tabs.close.request"`
- `DataType.CAPTURE` = `"tabs.capture.request"`
- `DataType.EXTRACT_DOM` = `"tabs.extract-dom.request"`
- `DataType.SCROLL` = `"tabs.scroll.request"`
- `DataType.FOCUS` = `"tabs.focus.request"`
- `DataType.OPEN_WINDOW` = `"tabs.open-window.request"`
- `DataType.QUERY` = `"tabs.query.request"`
- `DataType.QUERY_WINDOWS` = `"tabs.query-windows.request"`

- `DataType.OPENED` = `"tabs.opened.result"`
- `DataType.NAVIGATED` = `"tabs.navigated.result"`
- `DataType.CURRENT` = `"tabs.current.result"`
- `DataType.UPDATED` = `"tabs.updated.result"`
- `DataType.CLOSED` = `"tabs.closed.result"`
- `DataType.CAPTURED` = `"tabs.captured.result"`
- `DataType.DOM_EXTRACTED` = `"tabs.dom-extracted.result"`
- `DataType.SCROLLED` = `"tabs.scrolled.result"`
- `DataType.FOCUSED` = `"tabs.focused.result"`
- `DataType.WINDOW_OPENED` = `"tabs.window-opened.result"`
- `DataType.QUERIED` = `"tabs.queried.result"`
- `DataType.WINDOWS_QUERIED` = `"tabs.windows-queried.result"`
- `DataType.ERROR` = `"tabs.error.result"`

## Disposition Inputs (`inputs` in Engine)
| Signal | Handler | DataType | Schema | Description |
| :--- | :--- | :--- | :--- | :--- |
| `SignalType.OPEN` | `handleOpen` | `DataType.OPEN` | `openTabSchema` | Abre una nueva pestaña o ventana con la URL solicitada |
| `SignalType.NAVIGATE` | `handleNavigate` | `DataType.NAVIGATE` | `navigateTabSchema` | Navega la pestaña actual o indicada a una URL |
| `SignalType.GET_CURRENT` | `handleGetCurrent` | `DataType.GET_CURRENT` | `getCurrentTabSchema` | Obtiene el estado, URL y título de la pestaña activa |
| `SignalType.GO_BACK` | `handleGoBack` | `DataType.GO_BACK` | `goBackTabSchema` | Retrocede en el historial de la pestaña |
| `SignalType.GO_FORWARD` | `handleGoForward` | `DataType.GO_FORWARD` | `goForwardTabSchema` | Avanza en el historial de la pestaña |
| `SignalType.RELOAD` | `handleReload` | `DataType.RELOAD` | `reloadTabSchema` | Recarga la pestaña activa o indicada |
| `SignalType.CLOSE` | `handleClose` | `DataType.CLOSE` | `closeTabSchema` | Cierra la pestaña gestionada |
| `SignalType.CAPTURE` | `handleCapture` | `DataType.CAPTURE` | `captureTabSchema` | Captura la pantalla visible de la pestaña en JPEG/PNG |
| `SignalType.EXTRACT_DOM` | `handleExtractDom` | `DataType.EXTRACT_DOM` | `extractDomSchema` | Inyecta script para extraer el texto limpio, encabezados y enlaces del DOM |
| `SignalType.SCROLL` | `handleScroll` | `DataType.SCROLL` | `scrollTabSchema` | Desplaza verticalmente el scroll en la página |
| `SignalType.FOCUS` | `handleFocus` | `DataType.FOCUS` | `focusTabSchema` | Enfoca una pestaña y/o ventana trayéndola al primer plano del SO (mediante tabId, windowId o búsqueda por `query`/`url`) |
| `SignalType.OPEN_WINDOW` | `handleOpenWindow` | `DataType.OPEN_WINDOW` | `openWindowSchema` | Abre una nueva ventana del navegador y registra su ciclo |
| `SignalType.QUERY` | `handleQuery` | `DataType.QUERY` | `queryTabSchema` | Consulta las pestañas abiertas en el navegador |
| `SignalType.QUERY_WINDOWS` | `handleQueryWindows` | `DataType.QUERY_WINDOWS` | `queryWindowsSchema` | Consulta las ventanas abiertas en el navegador y sus pestañas estructuradas en `{ windows: BrowserWindowDetail[] }` |

## Disposition Outputs (`outputs` in Engine)
| Signal | DataType | Schema | Description |
| :--- | :--- | :--- | :--- |
| `SignalType.OPENED` | `DataType.OPENED` | `tabInfoSchema` | Confirmación de pestaña abierta |
| `SignalType.NAVIGATED` | `DataType.NAVIGATED` | `tabInfoSchema` | Pestaña navegada a nueva URL |
| `SignalType.CURRENT` | `DataType.CURRENT` | `tabInfoSchema` | Datos de la pestaña actual |
| `SignalType.UPDATED` | `DataType.UPDATED` | `tabInfoSchema` | Evento emitido al cambiar URL o completarse la carga de la página |
| `SignalType.CLOSED` | `DataType.CLOSED` | `tabClosedSchema` | Pestaña cerrada |
| `SignalType.CAPTURED` | `DataType.CAPTURED` | `tabCapturedSchema` | Imagen en base64 de la captura de pantalla |
| `SignalType.DOM_EXTRACTED` | `DataType.DOM_EXTRACTED` | `tabDomExtractedSchema` | Contenido semántico del DOM |
| `SignalType.SCROLLED` | `DataType.SCROLLED` | `tabInfoSchema` | Scroll ejecutado |
| `SignalType.FOCUSED` | `DataType.FOCUSED` | `tabFocusedSchema` | Foco de pestaña/ventana completado |
| `SignalType.WINDOW_OPENED` | `DataType.WINDOW_OPENED` | `windowInfoSchema` | Ventana abierta confirmada |
| `SignalType.QUERIED` | `DataType.QUERIED` | `tabsQueriedSchema` | Listado de pestañas consultadas |
| `SignalType.WINDOWS_QUERIED` | `DataType.WINDOWS_QUERIED` | `windowsQueriedSchema` | Listado de ventanas consultadas con sus pestañas |
| `SignalType.ERROR` | `DataType.ERROR` | `errorSchema` | Error en la operación solicitada |

## Body Schema (`bodySchema`)
- `currentTab`: `tabInfoSchema.optional()`
- `activeTabId`: `z.number().optional()`
- `activeWindowId`: `z.number().optional()`
- `managedWindows`: `z.array(windowInfoSchema).optional()`
- `openTabs`: `z.array(tabInfoSchema).optional()`

