# Dom Capability (`@nhiko/capability-dom`)

- **Kind**: Capability (`Capability<DomBody>`)
- **ID**: `dom` (Base/Offscreen/Pages) / `engine-dom` (Engine) / `shard-dom` (Shard)
- **Package**: `@nhiko/capability-dom`
- **Source Files**: `src/base.mts`, `src/schema.mts`, `src/types.mts`, `src/constants.mts`, `src/engine/index.mts`, `src/engine/offscreen.mts`, `src/pages/index.mts`, `src/shard/index.mts`
- **Scopes**: Engine / Offscreen / Pages / Shard (`./engine`, `./engine/offscreen`, `./pages`, `./shard`, `./constants`, `./types`, `./schema`)
- **Core Dependency**: `@christian-marino-alvarez/uca-core@^0.1.3`, `@nhiko/capability-communication@*`, `zod@*`
- **AIM**: Capability terminal pura para interactuar directamente con los elementos y contenido del DOM de la página web activa (clic, rellenar inputs, seleccionar opciones, filtrar, scroll e inspeccionar), inervada y gobernada por `@nhiko/uca-page-interaction`

## Signal Contract (`SignalType`)
### Inputs:
- `SignalType.CLICK` = `"dom.click"` (hacer clic en elemento por selector o texto visible)
- `SignalType.FILL` = `"dom.fill"` (escribir o rellenar input o textarea)
- `SignalType.SELECT` = `"dom.select"` (seleccionar opción en un dropdown)
- `SignalType.FILTER` = `"dom.filter"` (aplicar filtros inmobiliarios en los controles del portal activo)
- `SignalType.INSPECT` = `"dom.inspect"` (inspeccionar controles y tarjetas visibles en la página)
- `SignalType.SCROLL` = `"dom.scroll"` (desplazar la página arriba o abajo)

### Outputs:
- `SignalType.CLICKED` = `"dom.clicked"`
- `SignalType.FILLED` = `"dom.filled"`
- `SignalType.SELECTED` = `"dom.selected"`
- `SignalType.FILTERED` = `"dom.filtered"`
- `SignalType.INSPECTED` = `"dom.inspected"`
- `SignalType.SCROLLED` = `"dom.scrolled"`
- `SignalType.ACTIONS` = `"dom.actions"` (catálogo estructurado de acciones disponibles en la página activa: `clickable`, `fillable`, `filters`, `links`, `menu`, `listings`, `actions`, con `trigger?: 'inspect' | 'dom-action'`)
- `SignalType.SESSION` = `"dom.session"` (sesión DOM persistida en `chrome.storage.local` bajo `'nhiko:dom:session'` con `{ id, tabId, url, title, links, menu, buttons, forms, filters, listings, historyActions, timestamp }`, enlazada con `NavigationSession.domSessionId`)
- `SignalType.CHANGED` = `"dom.changed"` (objeto DOM consolidado `{ url, title, tabId, timestamp, forms, links, images, context, source }`)
- `SignalType.ERROR` = `"dom.error"`

## Catálogo de Acciones en Página (`PageActionCatalog` / `dom.actions` y `DomChangedPayload` / `dom.changed`)
- Extraído de forma unificada mediante `extractDomCatalogInPage()` tanto en `EngineDom` como en `ShardDom` (con priorización espacial por viewport al hacer scroll `window.scrollY > 120`, manteniendo siempre `h1` en cabeza y excluyendo ruido de navegación chrome, banners CMP/Cookiebot y cabeceras de contacto/idioma), estructurando en cada página web activa:
  - `clickable`: Objetos `{ text?, selector?, role? }` de botones, enlaces, chips y acordeones/tabs (`details > summary`, `[aria-expanded]`, `[role="tab"]`) pulsables (`click_element`).
  - `fillable`: Objetos `{ label?, placeholder?, selector? }` de inputs y textareas para escribir (`fill_input`, con soporte de `<label for>`, `<fieldset> legend`, `aria-label` y parámetro opcional `submit: boolean`).
  - `filters`: Objetos `{ label?, type?, options? }` de filtros inmobiliarios HTML5 acotados (omitidos en SERP `search-results`; agrupando checkboxes/radios por `<fieldset>`/`legend` o sección de filtro en `checkbox-group`/`radio-group`, más selects y chips inmobiliarios).
  - `forms`: Campos y formularios visibles (`id`, `name`, `type`, `label`, `placeholder`, `value`, `options`).
  - `links`: Enlaces visibles (`{ text: string }`) con su texto limpio (sin atributo `href` ni `<cite>`/URLs incrustadas).
  - `menu`: Elementos de menú de navegación visibles (`{ text: string }`, sin `href`).
  - `images`: Imágenes visibles con su `alt` y `src`.
  - `texts`: Encabezados (`h1–h3`) y bloques de texto visibles relevantes (hasta 12 ítems deduplicados).
  - `specs`: Características técnicas, precios, superficies, dormitorios y calidades inmobiliarias (`dl/dt/dd`, listas de características/calidades y resúmenes con cifras reales, incluido en `buildDomCatalogSignature` y `formatPageCatalogForPrompt`).
  - `listings`: Listados, filas tabulares y tarjetas de viviendas/tipologías visibles deduplicadas con título, precio y detalles.
  - `actions`: Array estructurado de objetos `PageActionItem` listos para ejecución técnica.
- **Extracción Estrictamente Bajo Demanda y Dominio DOM (`DOMParser`)**: `EngineDom` y `ShardDom` NO auto-inspeccionan en cada carga de página ni con `MutationObserver`. El parseo se ejecuta únicamente (1) ante petición explícita `dom.inspect` / `inspect_page` (`trigger: 'inspect'`), o (2) tras acciones del dominio DOM (`click`, `fill`, `select`, `filter`, `scroll`) que permanezcan en la misma URL con `tab.status === 'complete'` (`inspectSamePageAfterDomAction`, `trigger: 'dom-action'`); si la acción inició una navegación de pestaña, cede el control al dominio `Navigation` (`navigation.changed`).
- Exporta `sanitizeNonTrackingUrl(rawHref)` y `formatPageCatalogForPrompt(catalog)`: en `extractDomCatalogInPage()`, el `href` de los `<a>` solo se evalúa localmente para descartar enlaces no-HTTP o de tracking/publicidad (`/aclk`, `/aclick`, `/pagead/`, `/l.php`, `googleadservices.com`, `doubleclick.net`, etc.), eliminando `<cite>` y URLs incrustadas del texto y emitiendo `links` y `menu` exclusivamente con `{ text }` (cero `href`). `formatPageCatalogForPrompt` serializa `Filtros`, `Formularios`, `Entidades agrupadas` (`#1..#6`) y `Enlaces visibles (click_element)` sin URLs ni dominios por enlace.

## Tool Ownership & Canonical Tools Catalog (`DEFAULT_DOM_TOOLS`)
- `Dom` es el OWNER único de las herramientas de interacción dentro de la página (`DEFAULT_DOM_TOOLS` en `constants.mts`, sin funciones ni lógica), definiendo cada descriptor estrictamente conforme al estándar WebMCP `{ name, description, inputSchema, annotations }` (`readOnlyHint`, `destructiveHint`, `idempotentHint`, `openWorldHint`, `consequentialHint`, con `additionalProperties: false` en `inputSchema`):
  1. `click_element`: Hacer clic en botones, enlaces o chips por texto visible o selector (`inputSchema` requiere `text`).
  2. `fill_input`: Rellenar campos de texto como localidad, precio o habitaciones (`inputSchema` requiere `value`).
  3. `select_option`: Elegir opciones en menús desplegables (`inputSchema` requiere `value`).
  4. `filter_page`: Aplicar filtros inmobiliarios (`propertyType`, `location`, `minPrice`, `maxPrice`, `minRooms`, `minBathrooms`, `features`) sobre checkboxes, radios, labels, chips y enlaces dentro de contenedores HTML5 de filtrado en el portal activo.
  5. `inspect_page`: Extraer resumen estructurado de controles interactivos y listados visibles.
- Tanto `EngineDom` como `ShardDom` filtran `assistant.call` mediante `parseDomAssistantCall` (ignorando herramientas ajenas como `search`/`navigate`) y deduplican por `callId` (`lastProcessedCallId` -> `pendingAssistantAction`) bajo Single Return y 1 Handler = 1 Pulso.
- `ShardDom` deduplica las publicaciones de `dom.actions` usando `buildDomCatalogSignature` (`lastCatalogSignature`) para evitar emisiones repetidas tras mutaciones cosméticas sin cambios reales.

## Engine Implementation (`EngineDom`)
- Ejecuta los scripts en el contexto de la página activa mediante `chrome.scripting.executeScript({ target: { tabId }, func: ..., args: [...] })` con `args` estrictamente serializables en JSON (cero valores `undefined` en `click`, `fill`, `select`, `filter`, `scroll`).
- `parseDomAssistantCall` preserva `tabId` en los 6 verbos DOM, y `resolveTargetTabId` filtra estrictamente pestañas `http(s)://` (ignorando ventanas flotantes `chrome-extension://` de Document PiP).
- En `handleClick`, resuelve elementos por selectores CSS protegidos con `try/catch`, selectores de etiqueta genérica (`a`, `button`, `summary`) y coincidencia de encabezados (`h1–h4`) o texto normalizado sin diacríticos ni URLs incrustadas, ascendiendo vía `.closest('a[href], button, summary, [aria-expanded], [role="button"], [role="tab"]')` y eliminando `target="_blank"` para conservar la pestaña activa o la elegida (sin resolver ni devolver `href`). Re-inspecciona tras `650 ms` (`postActionInspectRequest`) y registra `[NavWorkflow] 5. DOM_EXTRACTED` en `handleInspect`, mientras `handleScroll` avanza por defecto el `80%` del viewport cuando `amount === 500`.
- Despacha eventos nativos (`input`, `change`, eventos de ratón) compatibles con frameworks SPA modernos (React, Angular, Vue).
- Cableado reactivo al bus con `CommunicationSignalType.CHANGED` en `reactTo` e `inputs` para recibir `assistant.call` de forma autónoma.

## Shard Implementation (`ShardDom`)
- Se ejecuta directamente en el contexto del Content Script (`app/shards/index.js`) en modo bajo demanda cuando es invocado en el bus del Shard (`dom.click`, `dom.fill`, `dom.select`, `dom.filter`, `dom.inspect`, `dom.scroll`), sin `MutationObserver` automático y dejando a `EngineDom` como único receptor autoritativo de `assistant.call` en Session Storage para evitar doble ejecución.
- `extractDomCatalogInPage()` filtra también cabeceras comerciales y selectores de idioma de portales (`Propietarios`, `Hipotecas`, `Buscas casa`, `Pon tu anuncio`, `Español`, etc.) para mantener limpio el catálogo operativo.

