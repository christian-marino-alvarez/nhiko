# TurnContext Capability (`@nhiko/capability-turn-context`)

- **Kind**: Capability (`Capability<TurnContextBody>`)
- **ID**: `turn-context`
- **Package**: `@nhiko/capability-turn-context`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/engine/offscreen.mts`, `src/engine/index.mts`
- **Scopes**: Engine / Offscreen (`./engine`, `./engine/offscreen`, `./constants`, `./schema`, `./types`)
- **AIM**: Evaluar y compilar determinísticamente el contexto de navegación (`resolveNavigationStatus`, `formatPageLabel`, `stripRawHttpUrls`, `formatActivePageSummary`, `formatOpenTabsSummary`, `extractVisibleLinkLabels` y `filterSearchEngineResultLabels` sobre enlaces sin `href` ni ruido cromático de buscadores `SERP_UI_NOISE_PATTERNS`), el estado de espera activa de carga (`evaluateNavigationWaitState`, `buildPendingNavigationWaitPrompt` con `targetHost` limpio), la deduplicación y prompts descriptivos libres al 100 % de URLs crudas `http(s)://`, cabeceras duplicadas ni etiquetas técnicas WebMCP (`evaluateDomUpdateEvent`, `buildDomFeedbackPrompt` con modo compacto SERP y `sanitizePageContextText`, `convertCatalogToDomPayload`), eventos de pestaña/PiP con cabecera `[SESIÓN DE ASISTENTE]` e ignorado de `pip-selected` sin pestaña web activa previa (`evaluateNavigationChangedEvent`, `buildTabFocusOrClosePrompt`) y respuestas/errores saneados de herramientas WebMCP (`buildToolOutcomeFeedbackPrompt`).

## Signal Contract (`SignalType`)
### Inputs:
- `turn-context.sync` (`handleSync`): Sincroniza la URL activa y metadatos de pestañas abiertas.
- `turn-context.reset` (`handleReset`): Reinicia el estado de contexto de turno.

### Outputs:
- `turn-context.synced`: Emite `{ url?, navigationStatus, isSearchEngine, timestamp }`.
- `turn-context.error`: Emite `{ operation, message }`.

## Invariants
- Cero variables de clase; estado exclusivamente en `disposition.aim.body` (`TurnContextBody`).
- `1 Handler = 1 Pulso` estricto y `Single Return` en todos los métodos y funciones.
- `constants.mts` 100% libre de funciones (`CONSTANTS_NO_LOGIC`) y código fuente estrictamente en inglés (`CODE_IN_ENGLISH`).
