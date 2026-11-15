# Navigation UCA (`@nhiko/uca-navigation`)

- **Kind**: UCA (`Uca<NavigationBody>`)
- **ID**: `navigation` / `engine-navigation` (Engine) / `offscreen-navigation` (Offscreen) / `pages-navigation` (Pages)
- **Package**: `@nhiko/uca-navigation`
- **Source Files**: `src/base.mts`, `src/schema.mts`, `src/types.mts`, `src/constants.mts`, `src/index.mts`, `src/engine/index.mts`, `src/engine/offscreen.mts`, `src/pages/index.mts`
- **Scopes**: Engine / Offscreen / Pages (`./engine`, `./engine/offscreen`, `./pages`, `./constants`, `./types`, `./schema`)
- **Catalogs**:
  - `EngineTabs` (`@nhiko/capability-tabs/engine`)
  - `EngineWindows` (`@nhiko/capability-windows/engine`)
  - `Communication` (`@nhiko/capability-communication/engine`)
  - `EngineStorage` (`@nhiko/capability-storage/engine`)
- **Core Dependency**: `@christian-marino-alvarez/uca-core@^0.1.3`, `@nhiko/capability-tabs@*`, `@nhiko/capability-storage@*`, `@nhiko/capability-communication@*`
- **AIM**: Gestionar y custodiar el dominio de navegación del usuario, registrando por dónde navega (URLs, pestañas, cambios de estado e historial) y proveyendo inputs para orquestar la navegación web permitiendo al asistente cognitivo navegar, buscar y controlar páginas

## Signal Contract (`SignalType`)

### Inputs (Comandos para cambiar o consultar la navegación):
- `SignalType.NAVIGATE` = `"navigation.navigate"`: Cargar una URL en el navegador (pestaña activa o nueva pestaña)
- `SignalType.SEARCH` = `"navigation.search"`: Buscar en la web mediante el navegador abriendo resultados
- `SignalType.BACK` = `"navigation.back"`: Retroceder en el historial de navegación
- `SignalType.FORWARD` = `"navigation.forward"`: Avanzar en el historial de navegación
- `SignalType.RELOAD` = `"navigation.reload"`: Recargar la página activa
- `SignalType.OPEN` = `"navigation.open"`: Abrir una nueva pestaña independiente en el navegador
- `SignalType.CLOSE` = `"navigation.close"`: Cerrar una pestaña concreta o la pestaña activa
- `SignalType.FOCUS` = `"navigation.focus"`: Traer al primer plano del SO una pestaña o ventana específica
- `SignalType.GET_SESSION` = `"navigation.get-session"`: Consultar el snapshot actual de la sesión de navegación
- `SignalType.GET_HISTORY` = `"navigation.get-history"`: Consultar las páginas y portales registrados en el historial de navegación
- `SignalType.CLEAR_HISTORY` = `"navigation.clear-history"`: Limpiar el historial de navegación registrado
- `CommunicationSignalType.CHANGED` = `"communication.changed"`: Recepción reactiva de cambios en Session Storage
- `SignalType.CALL` = `"assistant.call"`: Interpretar y ejecutar llamadas a herramientas de navegación emitidas por Assistant

### Outputs (Resultados y Notificaciones reactivas):
- `SignalType.NAVIGATED` = `"navigation.navigated"`: Notificación de inicio de navegación a una URL
- `SignalType.LOADED` = `"navigation.loaded"`: Notificación de página web cargada completamente con status 'complete'
- `SignalType.RECORDED` = `"navigation.recorded"`: Registro de una nueva página visitada en el historial del usuario
- `SignalType.SESSION` = `"navigation.session"`: Snapshot continuo del estado y sesión de navegación del usuario
- `SignalType.HISTORY` = `"navigation.history"`: Historial cronológico de navegación del usuario devuelto tras consulta
- `SignalType.HISTORY_CLEARED` = `"navigation.history-cleared"`: Confirmación de historial de navegación limpiado
- `SignalType.OPENED` = `"navigation.opened"`: Confirmación de pestaña abierta
- `SignalType.CLOSED` = `"navigation.closed"`: Confirmación de pestaña cerrada
- `SignalType.FOCUSED` = `"navigation.focused"`: Confirmación de pestaña y ventana enfocadas
- `SignalType.RELOADED` = `"navigation.reloaded"`: Confirmación de recarga de página
- `SignalType.ERROR` = `"navigation.error"`: Notificación de error durante una operación de navegación

## Registro y Custodia de Navegación del Usuario
- **Observación Continua**: Reacciona a `tabs.on-activated`, `tabs.on-updated`, `tabs.on-created` y `tabs.on-removed` emitidos por `EngineTabs`.
- **Deduplicación y Filtrado Inteligente**: Ignora URLs internas (`chrome://`, `chrome-extension://`, `devtools://`, `about:blank`) y filtra visitas idénticas consecutivas en menos de 2 segundos.
- **Persistencia en Local Storage**: Registra cada entrada en `history: NavigationHistoryEntry[]` (limitado a 50 entradas) y lo persiste automáticamente en `@nhiko/capability-storage` bajo la clave `'nhiko:navigation:history'`.
- **Restauración en Arranque**: En `onReady()`, recupera el historial previo desde `StorageFacade` y descubre las pestañas abiertas mediante `tabs.query`.

## Catálogo de Herramientas Canónicas (`DEFAULT_NAVIGATION_TOOLS`)
Navigation UCA es OWNER único de las herramientas operativas de navegación web (`DEFAULT_NAVIGATION_TOOLS` en `constants.mts`, sin funciones ni lógica), definiendo cada descriptor con `{ name, description, inputSchema, parameters, context, intention, proposito }` alineado con el estándar WebMCP / Chrome `LanguageModelTool` (`additionalProperties: false` en `inputSchema`):
  1. `navigate`: Cargar el portal o vivienda solicitada en el navegador (`inputSchema` requiere `url`).
  2. `search`: Localizar listados de viviendas acordes al criterio completo y abrir resultados (`inputSchema` requiere `query`).
  3. `open_tab`: Abrir una nueva pestaña independiente en el navegador (`inputSchema` requiere `url`).
  4. `back`: Volver a la página previa en el historial.
  5. `forward`: Avanzar a la página siguiente en el historial.
  6. `reload`: Recargar la página activa.
  7. `close_tab`: Cerrar una pestaña concreta o la pestaña activa.
  8. `focus`: Poner el foco en una pestaña o ventana trayéndola al primer plano del SO.
  9. `get_history`: Consultar las páginas y portales recientemente navegados y registrados por el usuario.
  10. `get_windows`: Consultar ventanas abiertas del navegador y sus pestañas vía `EngineWindows` (`windows.get-all`).
  11. `get_tabs`: Consultar todas las pestañas abiertas del navegador vía `EngineTabs` (`tabs.query`).

## Puente Cross-Context con Assistant (`assistant.call` y `navigation.exploring`)
- `@onStorageChanged('navigation.exploring')`: Confirma que el usuario ha iniciado la fase de exploración interactiva (`isExploring: true`).
- `@onStorageChanged('assistant.call')`: Reacciona a las llamadas a herramientas despachadas por `OffscreenAssistantUca` vía Session Storage en formato nativo Gemini / WebMCP (`{ name, args }`). Decodifica la herramienta canónica solicitada (`navigate`, `search`, `open_tab`, `back`, `forward`, `reload`, `close_tab`, `focus`, `get_history`, `get_windows`, `get_tabs`), normaliza URLs de forma puramente sintáctica (sin portales hardcodeados ni fallbacks deterministas), reutiliza la pestaña web activa salvo `newTab: true` (preservando la intención `search`/`navigate` aunque `newTab: true` esté presente), filtra URLs internas (`chrome://`, `chrome-extension://`) en `handleTabActivated`/`handleTabsQueried` para no publicar `navigation.session` de pestañas de sistema, y delega en `EngineTabs` y `EngineWindows` (cero llamadas directas a `chrome.*`) con estricto respeto a 1 Handler = 1 Pulso y Single Return.
