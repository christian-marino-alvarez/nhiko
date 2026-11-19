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
- **AIM**: Recibir las intenciones estructuradas de `@nhiko/uca-assistant` (`actions.intent` / `navigation.intent`, incluyendo `workflowState` y `assistantOffer`) y orquestar con un único LLM técnico sin estado (`clone() -> prompt() -> destroy()`) los tres dominios de herramientas:
  1. **`navigation`** (`@nhiko/uca-navigation`): Navegación web multi-pestaña (1 o N pestañas vía `open_tab`, `navigate`, `search`, `focus`, `close_tab`, `duplicate_tab`, `group_tabs`) exponiendo `openTabs` en el prompt de planificación y permitiendo `click_element`/`filter_page` también en `workflowState: 'navigate'`.
  2. **`pageInteraction`** (`@nhiko/uca-page-interaction` + `OffscreenSummarizer` bajo demanda): Interacción profunda con el DOM activo (`click_element`, `fill_input`, `select_option`, `filter_page`, `scroll_page`, `inspect_page`) con inyección de `tabId` restringida a herramientas scoped-by-tab (sin sobrescribir `focus`/`close_tab`/`open_tab`), resolución determinista de decisiones del usuario tras ofertas por voz (ordinales, marcas o confirmaciones breves y comparación en 1 o N pestañas) y propagación de `specs` técnicos y listados reales en `dom.changed`.
  3. **`userData`** (`@nhiko/uca-user-data`): BBDD estructurada y consultas en modo RAG determinista (`< 1 ms`), habilitando `save_property` / `save_appointment` / `save_favorite_page` estrictamente por gramática GBNF y guardia cuando existe petición explícita del usuario (`USER_EXPLICIT_SAVE_REGEX`) para erradicar guardados duplicados en preguntas conversacionales.

## Signal Contract (`SignalType`)
- **Inputs**: `actions.intent`, `actions.abort`, `actions.get-dom`, `communication.changed` (`actions.intent`, `navigation.intent`, `actions.abort`, `navigation.abort`, `navigation.session`, `navigation.changed`, `navigation.visual-capture`, `actions.get-dom`, `navigation.get-dom`, `page-interaction.catalog`, `dom.actions`), `llm.session-created`, `llm.response`, `llm.error`, `summarizer.summarized`, `summarizer.error`, `user-data.result`, `user-data.snapshot`.
- **Outputs**: `actions.call`, `actions.result` (con `requiresFeedback: boolean` para respuestas RAG/informes hacia `Assistant`), `actions.error`, `user-data.call`, `user-data.ingest-listings`, `llm.create-session`, `llm.infer` (con soporte `imageDataUrl` para extracción visual), `llm.cancel`, `summarizer.summarize`, `navigation.capture-tab`, `actions.visual-context`, `communication.set`.
- **Workflow ordenado (`scanPhase`: `orient | focus | present`) y Contexto Visual**:
  - **Acción 1 (`orient`)**: Expone semántica HTML5 (`pageKind`, `Filtros`, `Formularios`, `Anuncios destacados` agrupados por tarjeta antes de `Textos visibles` y omitiendo `specs` sueltos si hay `>= 2` listados) y pregunta al usuario sin profundizar.
  - **Acción 2 (`focus`)**: Tras la respuesta del usuario, `Actions` profundiza ejecutando scroll, filtros o selección en el DOM.
  - **Acción 3 (`present`)**: Presenta la acción ejecutada junto con los resultados actualizados (`source: 'dom-action'`).
  - **Fallback Visual (`chrome.tabs.captureVisibleTab`)**: Cuando el DOM en página no buscadora llega pobre/vacío, solicita `navigation.capture-tab`, extrae texto estructurado con una inferencia multimodal efímera (`VISUAL_EXTRACTION_SYSTEM_PROMPT`) y publica únicamente el texto compacto en `actions.visual-context` para que `Assistant` haga `append` sin saturar la ventana de contexto con imágenes.
- **Invariants**: Máximo 2 `baseSession` en todo el sistema (`Assistant` + `Actions`), poda dinámica de herramientas por dominio para compilación GBNF instantánea, Cero variables de clase, Single Return, 1 Handler = 1 Pulso estricto y `constants.mts` libre de funciones.
