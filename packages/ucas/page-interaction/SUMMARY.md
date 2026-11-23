# PageInteraction UCA (`@nhiko/uca-page-interaction`)

- **Kind**: UCA (`Uca<PageInteractionBody>`)
- **ID**: `page-interaction` / `engine-page-interaction` (Engine) / `offscreen-page-interaction` (Offscreen) / `pages-page-interaction` (Pages)
- **Package**: `@nhiko/uca-page-interaction`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/base.mts`, `src/engine/index.mts`, `src/engine/offscreen.mts`, `src/pages/index.mts`, `src/index.mts`
- **Scopes**: Engine / Offscreen / Pages (`./engine`, `./engine/offscreen`, `./pages`, `./constants`, `./types`, `./schema`)
- **Catalogs**: `Communication` (`@nhiko/capability-communication`) + `Dom` (`@nhiko/capability-dom`)
- **AIM**: Orquestar la interacción activa con el DOM de la página web cargada (clics, formularios, desplegables, filtros inmobiliarios, scroll e inspección bajo demanda), encapsulando a `@nhiko/capability-dom` como capability terminal pura y exponiendo el catálogo canónico `DEFAULT_PAGE_INTERACTION_TOOLS`.

## Catálogo Canónico de Herramientas (`DEFAULT_PAGE_INTERACTION_TOOLS`)
Cada descriptor sigue estrictamente el estándar WebMCP `{ name, description, inputSchema, annotations }`:
1. `click_element`: Clic nativo sobre botones, enlaces o anuncios visibles por `text`, `selector` o `role`.
2. `fill_input`: Escritura reactiva en campos de formulario con opción `submit: boolean`.
3. `select_option`: Selección de opciones en menús `<select>`.
4. `filter_page`: Aplicación directa de filtros inmobiliarios (`propertyType`, `location`, `minPrice`, `maxPrice`, `minRooms`, `minBathrooms`, `features`), saneados determinísticamente en `PageInteraction` mediante `sanitizePageInteractionFilterPayload` (limpia `features`, elimina límites `<= 0`/`null`, descarta `minPrice >= maxPrice` sin mínimo explícito del usuario y normaliza `operation` espurio `'rent'` con presupuestos de compra).
5. `scroll_page`: Desplazamiento vertical suave (`down` | `up`) con re-inspección automática si permanece en la misma URL.
6. `inspect_page`: Extracción bajo demanda del `PageActionCatalog` (`forms`, `links`, `images`, `texts`, `clickable`, `fillable`, `filters`, `listings`).

## Signal Contract (`SignalType`)
- **Inputs**: `page-interaction.click`, `page-interaction.fill`, `page-interaction.select`, `page-interaction.filter`, `page-interaction.scroll`, `page-interaction.inspect`, `page-interaction.call`, `communication.changed` (`page-interaction.call` / `assistant.call` deduplicado por `callId`), y señales de `Dom` (`dom.actions`, `dom.clicked`, `dom.filled`, `dom.selected`, `dom.filtered`, `dom.scrolled`, `dom.error`).
- **Outputs**: `page-interaction.catalog`, `page-interaction.result`, `page-interaction.error`, `dom.click`, `dom.fill`, `dom.select`, `dom.filter`, `dom.scroll`, `dom.inspect`, `communication.set`.
- **Invariants**: Cero variables de clase, Single Return, 1 Handler = 1 Pulso estricto (`commandSequenceId`, `catalogEventId`, `resultEventId`, `errorEventId`) y `constants.mts` 100% libre de funciones.
