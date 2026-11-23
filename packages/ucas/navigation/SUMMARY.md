# Navigation UCA (`@nhiko/uca-navigation`)

- **Kind**: UCA (`Uca<NavigationBody>`)
- **ID**: `navigation` / `engine-navigation` (Engine) / `offscreen-navigation` (Offscreen) / `pages-navigation` (Pages)
- **Package**: `@nhiko/uca-navigation`
- **Source Files**: `src/base.mts`, `src/schema.mts`, `src/types.mts`, `src/constants.mts`, `src/index.mts`, `src/engine/index.mts`, `src/engine/offscreen.mts`, `src/pages/index.mts`
- **Scopes**: Engine / Offscreen / Pages (`./engine`, `./engine/offscreen`, `./pages`, `./constants`, `./types`, `./schema`)
- **Catalogs**:
  - En Engine: `EngineTabs` (`@nhiko/capability-tabs/engine`), `EngineWindows` (`@nhiko/capability-windows/engine`), `Communication` (`@nhiko/capability-communication/engine`), `EngineStorage` (`@nhiko/capability-storage/engine`)
  - En Offscreen: `Communication` (`@nhiko/capability-communication/engine/offscreen`) — espejo ligero sin LLM
- **AIM**: Ejecutor determinista puro del dominio de navegación web multi-pestaña (1 o N pestañas) y custodio del objeto de sesión de navegación (`NavigationSession` con `status`: `'idle' | 'onsearch' | 'onpage'`, `tabId`, `windowId`, `url`, `title`, `domSessionId`, `pendingNavigation?: NavigationPendingLoad`, `openTabs?: NavigationTabSummary[]`, `history: [{ url, title, timestamp }]`, `workingTabId`, persistido en `chrome.storage.local` bajo `'nhiko:navigation:session'`).

## Interfaz Rica de Navegación (`SignalType` & `DEFAULT_NAVIGATION_TOOLS`)
Catálogo estándar WebMCP `{ name, description, inputSchema, annotations }` (13 herramientas en `es` / `en`) más comando interno de cancelación de espera (`cancel_navigation` vía `navigation.call`):
1. `navigate` (`navigation.navigate`): Cargar URL o portal conocido (`KNOWN_REAL_ESTATE_PORTAL_URLS`) en la pestaña de trabajo o nueva pestaña.
2. `search` (`navigation.search`): Buscar en la web combinando `query`, `location` y `portal` deduplicados palabra a palabra sin diacríticos (`buildDeduplicatedSearchQuery`).
3. `open_tab` (`navigation.open`): Abrir 1 o N pestañas independientes (`active: boolean`, `true` por defecto o `false` para pestañas secundarias de comparación sin secuestrar `workingTabId` ni emitir `navigation.changed` en segundo plano) o enfocar existente sin recargar su URL.
4. `close_tab` (`navigation.close`): Cerrar pestaña por `tabId`, coincidencia `query` o pestaña activa.
5. `focus` (`navigation.focus`): Enfocar pestaña o ventana abierta por `tabId`, `windowId`, `query` (con normalización sin diacríticos) o `url`, emitiendo `navigation.changed` (`eventType: 'tab-switched'`) incluso si ya figuraba activa detrás de PiP.
6. `back` / `forward` / `reload`: Control de historial y recarga (`bypassCache`).
7. `duplicate_tab` / `move_tab` / `group_tabs` / `ungroup_tabs` / `discard_tab`: Gestión rica de organización de pestañas de comparación de viviendas.
8. `get_session` / `get_tabs` / `get_windows` / `get_history` / `clear_history`: Consultas deterministas sobre la sesión, pestañas, ventanas e historial persistido en `'nhiko:navigation:history'`.
9. Helpers de intención y saneamiento determinista de dominio en `schema.mts`: `isExplicitNewTabRequest`, `isConversationalNonNavigationIntent`, `sanitizeNavigationToolCall`, `resolvePortalLinkFromSerp` y `buildNavigationFallbackSearchQuery` (validando grounding de URLs/rutas contra contexto, `visibleLinks` y `openTabs`, promoviendo `search` redundante en `onsearch` hacia `navigate({ url })` sobre portales inmobiliarios presentes en `visibleLinks`, ascendiendo homepages vacías a su enlace profundo SERP, filtrando `INVALID_SEARCH_PORTAL_PLACEHOLDERS` e incluyendo `obra nueva` cuando aplica `new_build`).

## Ejecución Reactiva e Invariantes
- Escucha llamadas en Session Storage (`navigation.call` y alias retrocompatible `assistant.call`) deduplicadas por `callId`, `windows.on-created` / `windows.on-removed` / `windows.on-focus-changed` (identificando la ventana flotante Document PiP vía `pipWindowId` / `pipTabId` para mantener `activeWindowId` / `lastNormalWindowId` / `tabs.create` / `windows.update` siempre apuntando a la ventana web normal sin ignorar PiP: cuando el usuario selecciona/enfoca la ventana PiP emite `navigation.changed` con `eventType: 'pip-selected'`, `status: 'left'` y `url: 'nhiko://pip'`), además de `navigation.capture-tab` delegando en `EngineTabs` (`tabs.capture-visible` -> `tabs.captured-visible`) para publicar `navigation.visual-capture` sin invocar `chrome.tabs` directamente desde la UCA.
- Emite `navigation.session` y el evento ligero `navigation.changed` (`status === 'complete' | 'left' | 'closed'`, `eventType?: 'navigated' | 'tab-switched' | 'tab-left' | 'tab-closed' | 'pip-selected'`, incluyendo `programmatic?: boolean` cuando la activación/navegación proviene de `Navigation`) hacia Session Storage.
- Cero variables de clase, Single Return, 1 Handler = 1 Pulso estricto (`pendingEngineCommand`, `pendingTabAction`, `sessionResultEventId`, `tabsResultEventId`, `historyResultEventId`) y `constants.mts` libre de funciones.
