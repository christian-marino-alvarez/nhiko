# Dom Capability (`@nhiko/capability-dom`)

- **Kind**: Capability (`Capability<DomBody>`)
- **ID**: `dom` (Base/Offscreen/Pages) / `engine-dom` (Engine) / `shard-dom` (Shard)
- **Package**: `@nhiko/capability-dom`
- **Source Files**: `src/index.mts`, `src/schema.mts`, `src/types.mts`, `src/constants.mts`, `src/engine/index.mts`, `src/engine/offscreen.mts`, `src/pages/index.mts`, `src/shard/index.mts`
- **Scopes**: Engine / Offscreen / Pages / Shard (`./engine`, `./engine/offscreen`, `./pages`, `./shard`, `./constants`, `./types`, `./schema`, `.`)
- **Core Dependency**: `@christian-marino-alvarez/uca-core@^0.1.3`, `@nhiko/capability-communication@*`, `zod@*`
- **AIM**: Proporcionar la capacidad de interactuar directamente con los elementos y contenido del DOM de la página web activa (clic, rellenar inputs, seleccionar opciones, filtrar e inspeccionar)

## Signal Contract (`SignalType`)
### Inputs:
- `SignalType.CLICK` = `"dom.click"` (hacer clic en elemento por selector o texto visible)
- `SignalType.FILL` = `"dom.fill"` (escribir o rellenar input o textarea)
- `SignalType.SELECT` = `"dom.select"` (seleccionar opción en un dropdown)
- `SignalType.FILTER` = `"dom.filter"` (aplicar filtros inmobiliarios en los controles del portal activo)
- `SignalType.INSPECT` = `"dom.inspect"` (inspeccionar controles y tarjetas visibles en la página)
- `SignalType.SCROLL` = `"dom.scroll"` (desplazar la página arriba o abajo)
- `CommunicationSignalType.CHANGED` = `"communication.changed"` (recibe llamadas de herramientas de interacción en página sincronizadas a Session Storage)

### Outputs:
- `SignalType.CLICKED` = `"dom.clicked"`
- `SignalType.FILLED` = `"dom.filled"`
- `SignalType.SELECTED` = `"dom.selected"`
- `SignalType.FILTERED` = `"dom.filtered"`
- `SignalType.INSPECTED` = `"dom.inspected"`
- `SignalType.SCROLLED` = `"dom.scrolled"`
- `SignalType.ACTIONS` = `"dom.actions"` (catálogo estructurado de acciones disponibles en la página activa: `clickable`, `fillable`, `filters`, `listings`, `actions`)
- `SignalType.ERROR` = `"dom.error"`
- `CommunicationSignalType.SET` = `"communication.set"` (sincroniza `dom.actions` y snapshots a Session Storage)

## Catálogo de Acciones en Página (`PageActionCatalog` / `dom.actions`)
- Descubre y estructura de forma autónoma en cada página activa:
  - `clickable`: Botones, enlaces y chips pulsables (`click_element`).
  - `fillable`: Inputs y textareas para escribir (`fill_input`).
  - `filters`: Filtros de tipo de vivienda, precio y dormitorios disponibles (`filter_page`).
  - `listings`: Listados y tarjetas de viviendas visibles con título, precio, detalles y URL.
  - `actions`: Array estructurado de objetos `PageActionItem` listos para ejecución por el modelo.
- **Extracción Automática en Carga de Página**: `EngineDom` reacciona a `navigation.session` (`status === 'ready'`). Al completarse la carga de una página web externa, extrae el catálogo y emite `dom.actions` hacia Session Storage para que `AssistantUca` mantenga al modelo 100% informado de lo que puede hacer.
- Exporta `formatPageCatalogForPrompt(catalog)` para serializar el catálogo en un bloque conciso y situacional para el LLM.

## Tool Ownership & Canonical Tools Catalog (`DEFAULT_DOM_TOOLS`)
- `Dom` es el OWNER único de las herramientas de interacción dentro de la página:
  1. `click_element`: Hacer clic en botones, enlaces o chips por texto visible o selector.
  2. `fill_input`: Rellenar campos de texto (localidad, precio, habitaciones).
  3. `select_option`: Elegir opciones en menús desplegables.
  4. `filter_page`: Aplicar filtros inmobiliarios (tipo de vivienda, precio, habitaciones, zona).
  5. `inspect_page`: Extraer resumen estructurado de controles interactivos y listados visibles.
- Exporta `getDomTools(lang)` y `formatDomToolsForPrompt(lang)` para ser consumidas e inyectadas por `AssistantUca` en el `systemPrompt`.

## Engine Implementation (`EngineDom`)
- Ejecuta los scripts en el contexto de la página activa mediante `chrome.scripting.executeScript({ target: { tabId }, func: ... })`.
- Resuelve automáticamente la pestaña activa si no se proporciona un `tabId` explícito.
- Despacha eventos nativos (`input`, `change`, eventos de ratón) compatibles con frameworks SPA modernos (React, Angular, Vue).
- Cableado reactivo al bus con `CommunicationSignalType.CHANGED` en `reactTo` e `inputs` para recibir `assistant.call` y `navigation.session` de forma autónoma.

## Shard Implementation (`ShardDom`)
- Se ejecuta directamente en el contexto del Content Script (`app/shards/index.js`) inyectado en la página web.
- Tiene acceso directo e instantáneo al DOM vivo (`window.document`), ejecutando clics, rellenos de input y filtros con eventos nativos sin serialización por IPC.
- Observa mutaciones con `MutationObserver` y extrae el catálogo de acciones e inmuebles (`PageActionCatalog`), publicándolo inmediatamente a Session Storage (`dom.actions`) para consumo de `AssistantUca`.
- Escucha `@onStorageChanged('assistant.call')` gracias a `TRUSTED_AND_UNTRUSTED_CONTEXTS` en `Communication`.

