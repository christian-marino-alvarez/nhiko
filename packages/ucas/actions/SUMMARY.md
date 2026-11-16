# Actions UCA (`@nhiko/uca-actions`)

- **Kind**: UCA (`Uca<ActionsBody>`)
- **ID**: `actions` / `engine-actions` (Engine) / `offscreen-actions` (Offscreen) / `pages-actions` (Pages)
- **Package**: `@nhiko/uca-actions`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/base.mts`, `src/engine/index.mts`, `src/engine/offscreen.mts`, `src/pages/index.mts`, `src/index.mts`
- **Scopes**: Engine / Offscreen / Pages (`./engine`, `./engine/offscreen`, `./pages`, `./constants`, `./types`, `./schema`)
- **Catalogs (Offscreen)**:
  - `Communication` (`@nhiko/capability-communication/engine/offscreen`)
  - `OffscreenLlmUca` (`@nhiko/uca-llm/engine/offscreen`, con `isolatedBridge: true`, `temperature: 0.2`, `topK: 20` y clones efímeros `useFreshClone: true`)
  - `OffscreenSummarizer` (`@nhiko/capability-summarizer/engine/offscreen`)
  - `OffscreenUserDataUca` (`@nhiko/uca-user-data/engine/offscreen`)
- **AIM**: Recibir las intenciones estructuradas de `@nhiko/uca-assistant` (`actions.intent` / `navigation.intent`) y orquestar con un único LLM técnico sin estado (`clone() -> prompt() -> destroy()`) los tres dominios de herramientas:
  1. **`navigation`** (`@nhiko/uca-navigation`): Navegación web rica y control de pestañas/ventanas manteniendo sincronizado `NavigationSession`.
  2. **`pageInteraction`** (`@nhiko/uca-page-interaction` + `OffscreenSummarizer` bajo demanda): Interacción directa con el DOM activo (`click_element`, `fill_input`, `select_option`, `filter_page`, `scroll_page`, `inspect_page`) más resumen determinista inmediato (`< 5 ms`, `0 ms` de GPU) en `dom.changed`, reservando `summarize_page` (`OffscreenSummarizer`) como tool explícita bajo demanda cuando el usuario pida resumir o sintetizar contenido extenso.
  3. **`userData`** (`@nhiko/uca-user-data`): BBDD estructurada y consultas en modo RAG determinista (`< 1 ms`) sobre **pisos**, **citas**, **requisitos** y **páginas favoritas**, además de ingesta automática en `0 ms` de GPU de los anuncios visibles en portales e informes consolidados (`build_user_report`).

## Signal Contract (`SignalType`)
- **Inputs**: `actions.intent`, `actions.abort`, `actions.get-dom`, `communication.changed` (`actions.intent`, `navigation.intent`, `actions.abort`, `navigation.abort`, `navigation.session`, `navigation.changed`, `actions.get-dom`, `navigation.get-dom`, `page-interaction.catalog`, `dom.actions`), `llm.session-created`, `llm.response`, `llm.error`, `summarizer.summarized`, `summarizer.error`, `user-data.result`, `user-data.snapshot`.
- **Outputs**: `actions.call`, `actions.result` (con `requiresFeedback: boolean` para respuestas RAG/informes hacia `Assistant`), `actions.error`, `user-data.call`, `user-data.ingest-listings`, `llm.create-session`, `llm.infer`, `llm.cancel`, `summarizer.summarize`, `communication.set`.
- **Invariants**: Máximo 2 `baseSession` en todo el sistema (`Assistant` + `Actions`), poda dinámica de herramientas por dominio para compilación GBNF instantánea, Cero variables de clase, Single Return, 1 Handler = 1 Pulso estricto y `constants.mts` libre de funciones.
