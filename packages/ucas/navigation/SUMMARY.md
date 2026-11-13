# Navigation UCA (`@nhiko/uca-navigation`)

- **Kind**: UCA (`Uca<NavigationBody>`)
- **ID**: `navigation` / `engine-navigation` (Engine) / `offscreen-navigation` (Offscreen) / `pages-navigation` (Pages)
- **Package**: `@nhiko/uca-navigation`
- **Source Files**: `src/base.mts`, `src/schema.mts`, `src/types.mts`, `src/constants.mts`, `src/engine/index.mts`, `src/engine/offscreen.mts`, `src/pages/index.mts`
- **Scopes**: Engine / Offscreen / Pages (`./engine`, `./engine/offscreen`, `./pages`, `./constants`, `./types`, `./schema`)
- **Catalogs**:
  - `EngineTabs` (`@nhiko/capability-tabs/engine`)
  - `Communication` (`@nhiko/capability-communication/engine`)
- **Core Dependency**: `@christian-marino-alvarez/uca-core@^0.1.3`, `@nhiko/capability-communication@*`, `@nhiko/capability-tabs@*`
- **AIM**: Gestionar de forma determinista y 100% reactiva la sesión de navegación web y control de pestañas en respuesta a las órdenes de AssistantUca, sincronizando el contexto activo mediante NavigationSession

## Signal Contract (`SignalType`)
### Inputs:
- `SignalType.NAVIGATE` = `"navigation.navigate"` (navegar a URL)
- `SignalType.GET_CURRENT` = `"navigation.get-current"` (obtener página y pestaña actual)
- `SignalType.BACK` = `"navigation.back"` (retroceder página)
- `SignalType.NEXT` = `"navigation.next"` (avanzar página)
- `SignalType.SEARCH` = `"navigation.search"` (buscar en buscador configurado)
- `SignalType.OPEN` = `"navigation.open"` (abrir nueva pestaña)
- `SignalType.CLOSE` = `"navigation.close"` (cerrar pestaña)
- `SignalType.SNAPSHOT` = `"navigation.snapshot"` (captura semántica DOM o visual screenshot)
- `SignalType.RELOAD` = `"navigation.reload"` (recargar página)
- `SignalType.SCROLL` = `"navigation.scroll"` (desplazar página)
- `SignalType.FOCUS` = `"navigation.focus"` (dar foco a pestaña o ventana específica trayéndola al frente del sistema operativo mediante `tabId`, `windowId`, o por búsqueda inteligente con `query` o `url`)
- `SignalType.OPEN_WINDOW` = `"navigation.open-window"` (abrir una nueva ventana independiente del navegador)
- `SignalType.GET_TABS` = `"navigation.get-tabs"` (consultar y sincronizar todas las pestañas abiertas en el navegador)
- `SignalType.GET_WINDOWS` = `"navigation.get-windows"` (consultar y sincronizar todas las ventanas abiertas en el navegador con sus pestañas)
- `'navigation.exploring'` = `"navigation.exploring"` (evento emitido al pulsar "Comenzar a explorar" / "Volver a explorar", desbloqueando la carga y foco de páginas de navegación externa)
- `CommunicationSignalType.CHANGED` = `"communication.changed"` (recibe directamente llamadas de herramientas `'assistant.call'` sincronizadas a Session Storage por `OffscreenAssistantUca`, decodificadas mediante `@onStorageChanged('assistant.call')` sin intermediarios)
- `'assistant.call'` (interpretar y ejecutar llamadas a herramientas de navegación emitidas por Assistant: `navigate`, `search`, `snapshot`, `scroll`, `back`, `reload`, `focus`, `open_window`, `close_tab`, `close_tabs`, `get_tabs`, `get_windows`, soportando aliases comunes del SLM como `open_website`, `open_site`, `open_page`, `browse`, `search_details`, `search_properties`, `list_tabs`, `list_windows`, `filter_properties`, normalizando automáticamente prefijos de protocolo `https://`, dominios como `fotocasa` -> `https://www.fotocasa.es` y fallback de query o url)

### Auto-Apertura, Detección de Dominio y Gestión de Pestañas y Ventanas (`EngineNavigationUca`):
- Si no existe una pestaña gestionada activa (`tabId === undefined`), `handleNavigate` y `handleSearch` despachan automáticamente `tabs.open` (`TabsSignalType.OPEN`) abriendo la página solicitada o la búsqueda en una nueva pestaña activa y vinculando su `tabId` y `windowId` al recibir `tabs.opened`. Además, al navegar con `navigate`, si ya existe una pestaña abierta con el mismo dominio de destino y no se solicita explícitamente `newTab: true`, NavigationUca conmuta automáticamente el foco (`TabsSignalType.FOCUS`) hacia dicha pestaña y eleva su ventana al primer plano del SO (`chrome.windows.update(windowId, { focused: true })`), evitando aperturas o duplicaciones redundantes.
- Soporta apertura de múltiples ventanas (`open-window`), rastreando `managedWindows` con sus respectivos `windowId` y pestañas asociadas, y conmutando el foco entre ventanas y pestañas vía `tabs.focus`.

### Outputs:
- `SignalType.NAVIGATED` = `"navigation.navigated"`
- `SignalType.CURRENT` = `"navigation.current"`
- `SignalType.LOADED` = `"navigation.loaded"` (página web cargada completamente con status 'complete')
- `SignalType.SNAPSHOT_RESULT` = `"navigation.snapshot-result"` (resultado de extracción semántica o visual)
- `SignalType.CLOSED` = `"navigation.closed"`
- `SignalType.FOCUSED` = `"navigation.focused"` (confirmación de foco en pestaña/ventana)
- `SignalType.WINDOW_OPENED` = `"navigation.window-opened"` (confirmación de nueva ventana abierta)
- `SignalType.TABS` = `"navigation.tabs"` (lista estructurada de pestañas abiertas devuelta tras consulta)
- `SignalType.WINDOWS` = `"navigation.windows"` (lista estructurada de ventanas y pestañas abiertas devuelta tras consulta)
- `SignalType.SESSION` = `"navigation.session"` (estado continuo de sesión web emitido al bus y sincronizado a Session Storage vía `CommunicationSignalType.SET` para alimentar el contexto cognitivo de Assistant)
- `SignalType.ERROR` = `"navigation.error"`

## Body Schema (`NavigationBody`)
- `currentUrl`: string
- `title`: string
- `tabId`: number | undefined
- `windowId`: number | undefined
- `managedWindows`: NavigationWindowInfo[] | undefined
- `openTabs`: NavigationOpenTab[] | undefined
- `isExploring`: boolean | undefined (indica si el usuario ha iniciado la exploración de vivienda)
- `nhikoTabId`: number | undefined (identificador de la pestaña de Nhiko)
- `nhikoWindowId`: number | undefined (identificador de la ventana de Nhiko)
- `status`: `'idle' | 'navigating' | 'loading' | 'ready' | 'analyzing' | 'error'`
- `history`: string[]
- `historyIndex`: number
- `searchEngine`: string
- `lastSnapshot`: NavigationSnapshotResult | undefined
- `geolocation`: NavigationGeolocation | undefined (`city`, `region`, `country`, `latitude`, `longitude`, `timezone`, `source: 'gps' | 'browser-locale' | 'portal-url' | 'inferred'`)

## Startup Nhiko Focus Guard & Exploration Gate
- **Foco asegurado en la página de Nhiko al arrancar**: Durante la inicialización (`onInnervated`), al descubrir las pestañas abiertas (`tabs.query` -> `handleTabsQueried`), si `isExploring` es falso, EngineNavigationUca detecta la pestaña de Nhiko (`app/pages/index.html`) y fuerza el foco en ella (`tabs.focus`), impidiendo que pestañas externas preexistentes usurpen el foco o el estado activo de la sesión.
- **Bloqueo preventivo de navegación externa**: Mientras `isExploring` sea falso (`!this.body?.isExploring`), cualquier comando de navegación (`navigate`, `search`, `open`, `open_window`, o llamadas WebMCP desde Assistant) es neutralizado preventivamente. Tampoco se adoptan pestañas externas que finalicen su carga en `handleTabsUpdated`.
- **Desbloqueo al pulsar "Explorar"**: Al pulsar "Comenzar a explorar" o "Volver a explorar", `PageAppUca` emite `navigation.exploring: { exploring: true }` hacia Session Storage vía Communication. `EngineNavigationUca` recibe este pulso mediante `@onStorageChanged('navigation.exploring')`, transicionando `isExploring` a `true` y permitiendo a partir de ese instante la carga, navegación y foco de las páginas de la sesión. Si una navegación se dirige a la propia pestaña de Nhiko, NavigationUca abre una nueva pestaña (`TabsSignalType.OPEN`) para preservar intacta la página de Nhiko.

## Geolocation & Session Bridge (`NavigationSession`)
- **`navigationGeolocationSchema` / `NavigationGeolocation`**: Permite anclar el contexto situacional del usuario detectando el entorno geográfico real sin inventar topónimos ni hardcodear ciudades en los prompts. Se nutre reactivamente a partir de la zona horaria del navegador (`Intl.DateTimeFormat().resolvedOptions().timeZone`), el locale/idioma, o la extracción dinámica de localidades en consultas de búsqueda y URLs de portales inmobiliarios.
- `NavigationSession` incluye `tabId?: number`, `windowId?: number`, `managedWindows?: NavigationWindowInfo[]`, `openTabs?: NavigationOpenTab[]` y `geolocation?: NavigationGeolocation`, emitido al bus reactivo (`navigation.session`) y sincronizado a Session Storage mediante `CommunicationSignalType.SET` en cada navegación o cambio de estado.
- **Lectura de ventanas y pestañas abiertas al arrancar**: En su fase de inicio (`onReady`), `EngineNavigationUca` despacha inmediatamente `tabs.query-windows` (`TabsSignalType.QUERY_WINDOWS`) hacia `EngineTabs`, descubriendo todas las ventanas abiertas en el navegador y sus pestañas mediante `BrowserWindowDetail` (soportando tanto `windowId` canónico como fallback `id`). Sincroniza `managedWindows` y `openTabs` dentro de `NavigationSession` para que Assistant nutra el contexto del LLM desde el primer instante.

## Tool Ownership & Canonical Tools Catalog (`DEFAULT_NAVIGATION_TOOLS`)
- **NavigationUca es el OWNER único de las herramientas y capacidades operativas web**:
  `AssistantUca` no posee ni define herramientas de navegación hardcodeadas; consume las herramientas de `NavigationUca` (`getNavigationTools`, `formatNavigationToolsForPrompt`) cuando lo requiere e inyecta la sección de herramientas directamente en su `systemPrompt`.
- **Tool Schema Contract** (`navigationToolDefinitionSchema` / `NavigationToolDefinition`):
  `{ name, description, parameters, context?, intention?, proposito? }`
- **Métodos y funciones exportadas**:
  - `NavigationUca.getTools(lang?: string)` / `EngineNavigationUca.getTools(lang?: string)`: Retorna las herramientas localizadas.
  - `getNavigationTools(lang?: string)`: Acceso funcional al array canónico de herramientas para `es` y `en`.
  - `formatNavigationToolsForPrompt(lang?: string)`: Genera el bloque estructurado de texto para el `systemPrompt` de Gemini Nano.
  - Catálogo nativo exportado:
    1. `search`: Localizar listados de viviendas acordes al criterio geográfico y abrir resultados (`query`).
    2. `navigate`: Cargar directamente el portal o vivienda solicitada en la pestaña activa (`url`).
    3. `snapshot`: Extraer texto semántico o captura visual (`type: 'dom' | 'visual' | 'all'`).
    4. `scroll`: Desplazar verticalmente la vista (`direction`, `amount`).
    5. `back`: Volver a la página o listado previo.
    6. `reload`: Recargar la página activa ante fallo o desactualización.
    7. `focus`: Poner el foco en una pestaña o ventana específica trayéndola al primer plano (`tabId`, `windowId`).
    8. `open_window`: Abrir una nueva ventana de navegador independiente (`url`, `focused`, `width`, `height`).
    9. `close_tab`: Cerrar una pestaña concreta del navegador o la pestaña activa externa (`tabId`).
    10. `close_tabs`: Cerrar todas las pestañas externas abiertas en el navegador (protegiendo siempre la pestaña de Nhiko).
    11. `get_tabs`: Consultar y listar las pestañas abiertas en el navegador con sus títulos, URLs e IDs.
    12. `get_windows`: Consultar y listar las ventanas abiertas en el navegador con sus IDs, estado de foco y pestañas contenidas.
    13. `filter_properties`: Ajustar criterios de selección en el entorno inmobiliario activo (`maxPrice`, `minRooms`, `location`).

## Deterministic Reactive Architecture
- NavigationUca opera de forma 100% determinista sin sesión de LLM propia: ejecuta directamente comandos procedentes de AssistantUca mediante EngineTabs, y emite de forma continua `navigation.session` (`NavigationSession`) hacia Session Storage para que AssistantUca actualice la memoria activa de Gemini Nano mediante appends automáticos.
- **Idempotencia de Sesión y Supresión de Dobles Pulsos**: `syncSession()` implementa una guardia estricta basada en `lastSyncedSessionKey` en `NavigationBody` (`tabId:currentUrl:status:isExploring:openTabsCount:title`). Si el estado de la sesión no presenta cambios efectivos o se disparan múltiples decoradores causales en el mismo turno (ej. `currentUrl` y `status`), `syncSession()` omite emisiones redundantes, garantizando exactamente 1 pulso limpio de `navigation.session` y 1 pulso de `communication.set`.

