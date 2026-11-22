# Assistant UCA (`@nhiko/uca-assistant`)

- **Kind**: UCA (`Uca<AssistantBody>`)
- **ID**: `assistant` (Engine) / `offscreen-assistant` (Offscreen)
- **Package**: `@nhiko/uca-assistant`
- **Source Files**: `src/engine/index.mts`, `src/engine/offscreen.mts`, `src/pages/index.mts`, `src/constants.mts`, `src/schema.mts`, `src/types.mts`
- **Scopes**: Engine / Offscreen / Pages (`./engine`, `./engine/offscreen`, `./pages`, `./constants`, `./types`, `./schema`)
- **Catalogs**:
  - `Communication` (`@nhiko/capability-communication/engine` / `engine/offscreen` / `pages`)
  - `LlmUca` (`@nhiko/uca-llm/engine` / `engine/offscreen`)
  - `EngineNavigationUca` (`@nhiko/uca-navigation/engine`)
  - `PageInteractionUca` (`@nhiko/uca-page-interaction/engine` / `engine/offscreen`)
  - `OffscreenHearingUca` (`@nhiko/uca-hearing/engine/offscreen`, en Offscreen)
  - `OffscreenVoiceUca` (`@nhiko/uca-voice/engine/offscreen`, en Offscreen)
  - `OffscreenWorkflow` (`@nhiko/capability-workflow/engine/offscreen`, en Offscreen)
- **Core Dependency**: `@christian-marino-alvarez/uca-core@^0.1.3`, `@nhiko/capability-communication@*`, `@nhiko/uca-page-interaction@*`, `@nhiko/uca-user-data@*`, `@nhiko/uca-llm@*`, `@nhiko/uca-navigation@*`, `@nhiko/uca-hearing@*`, `@nhiko/uca-voice@*`
- **AIM**: Gestionar la conversación limpia y cercana del asistente cognitivo en Engine, Offscreen y Pages sin contaminar su KV-Cache con volcados de datos ni esquemas pesados de herramientas.

## Catalogs
- `Communication` (`@nhiko/capability-communication/engine`, `engine/offscreen` o `pages`)
- `LlmUca` (`@nhiko/uca-llm/engine` o `engine/offscreen`)
- `EngineNavigationUca` (`@nhiko/uca-navigation/engine`)
- `Dom` (`@nhiko/capability-dom/engine` o `engine/offscreen`)

## Statuses (`AssistantStatus`)
- `'downloading'`: Modelo o recursos del asistente en proceso de descarga e inicialización acústica paralela de Piper.
- `'downloaded'`: Modelo o recursos del asistente descargados y presentes localmente.
- `'preparing'`: Creación y precalentamiento JIT de la sesión de inferencia en curso.
- `'ready'`: Asistente preparado, inicializado y listo para recibir órdenes.
- `'speaking'`: Asistente ejecutando una locución o emitiendo habla.
- `'thinking'`: Asistente procesando, razonando o esperando respuesta de inferencia.
- `'waiting'`: Asistente en reposo / espera activa de la siguiente interacción.
- `'typing'`: Asistente generando o simulando texto / mecanografía.
- `'listening'`: Asistente escuchando activamente la entrada de audio / voz.

## Signal Contract (`SignalType`)
### Verbos de entrada (Input Action Verbs):
- `SignalType.CONFIGURE` = `"assistant.configure"`
- `SignalType.CHECK_SUITABILITY` = `"assistant.check-suitability"`
- `SignalType.DOWNLOAD` = `"assistant.download"`
- `SignalType.PREPARE` = `"assistant.prepare"`
- `SignalType.SPEAK` = `"assistant.speak"`
- `SignalType.THINK` = `"assistant.think"`
- `SignalType.WAIT` = `"assistant.wait"`
- `SignalType.TYPE` = `"assistant.type"`
- `SignalType.LISTEN` = `"assistant.listen"`
- `SignalType.APPEND` = `"assistant.append"`
- `LlmSignalType.SESSION_CREATED` = `"llm.session-created"`
- `LlmSignalType.STREAMED` = `"llm.streamed"` (reemplaza a stream-chunk, consumiendo ReadableStream transformado)
- `LlmSignalType.QUOTA` = `"llm.quota"` (monitoreo de cuota de contexto de Prompt API para rotación limpia vía `cloneFromBase`)
- `DomSignalType.ACTIONS` = `"dom.actions"` (recibe el catálogo estructurado de acciones de la página activa desde Dom)

### Salidas de estado y ciclo de vida (Outputs):
- `SignalType.SUITABILITY` = `"assistant.suitability"`
- `SignalType.PROGRESS` = `"assistant.progress"`
- `SignalType.AVAILABLE` = `"assistant.available"`
- `SignalType.STREAM` = `"assistant.stream"`
- `SignalType.TRANSCRIPT` = `"assistant.transcript"`
- `SignalType.RESPONSE` = `"assistant.response"`
- `SignalType.DOWNLOADED` = `"assistant.downloaded"`
- `SignalType.READY` = `"assistant.ready"`
- `SignalType.SPEAKING` = `"assistant.speaking"`
- `SignalType.SPOKEN` = `"assistant.spoken"`
- `SignalType.THINKING` = `"assistant.thinking"`
- `SignalType.THOUGHT` = `"assistant.thought"`
- `SignalType.WAITING` = `"assistant.waiting"`
- `SignalType.TYPING` = `"assistant.typing"`
- `SignalType.TYPED` = `"assistant.typed"`
- `SignalType.LISTENING` = `"assistant.listening"`
- `SignalType.LISTENED` = `"assistant.listened"`
- `SignalType.CALL` = `"assistant.call"`
- `SignalType.ERROR` = `"assistant.error"`
- `HearingSignalType.FEED_SPOKEN` = `"hearing.feed-spoken"`
- `LlmSignalType.CONFIGURE` = `"llm.configure"`
- `LlmSignalType.DOWNLOAD` = `"llm.download"`
- `LlmSignalType.STREAM` = `"llm.stream"`
- `LlmSignalType.CREATE_SESSION` = `"llm.create-session"`
- `LlmSignalType.APPEND` = `"llm.append"`

## Cognitive Session & Structured Output Schemas
- **`rulesSchema` / `RulesConfig`**: Define la personalidad y directivas ontológicas del asistente (`assistantName`, `role`, `tone`, `rules`, `limits`, `tools` WebMCP). Despojado de determinismos procedurales, listas negativas de palabras y ejemplos rígidos: el rol se concibe exclusivamente como tu compañero y asesor inmobiliario (experto en la compra y venta de pisos y viviendas, prohibiendo presentarse como "tu compañero humano" o autodefinirse como humano), con tono cálido, cercano, sereno y sobrio, sin fórmulas ceremoniales ni muletillas corporativas ("perfecto", "genial", "estoy aquí para..."), comprendiendo la totalidad vivencial del usuario (economía real, ritmo cotidiano, anhelos íntimos) y compartiendo sabiduría situada sobre el hogar. Incluye directivas y límites estrictos:
  1. **Límite temático estricto (Compra y venta de pisos)**: Ámbito exclusivo de conocimiento y conversación restringido a la compra y venta de viviendas (búsqueda, comparación de pisos, precios, zonas, calidades, hipotecas, visitas). Cualquier consulta ajena (recetas, deportes, programación, política, etc.) debe ser declinada amablemente con calidez humana reconduciendo la conversación a la vivienda.
  2. Directivas contra disclaimers de IA (prohibición de definirse como modelo de lenguaje o IA).
  3. Directivas de interacción activa en página mediante herramientas de Dom (`click_element`, `fill_input`, `filter_page`, `inspect_page`).
- **`contextualRulesSchema` / `ContextualRules` & `conversationalStateSchema`**: Esquemas ontológicos con directivas y reglas cognitivas dinámicas gobernadas mediante `.describe()`. Centralizan las directivas del estado conversacional (`hasIntroduced`) y límites temáticos (`domainBoundary`). La función `resolveContextualSystemInstruction` extrae e inyecta dinámicamente estas reglas leyendo directamente los metadatos `.describe()` (`.description`) de los esquemas, erradicando directivas hardcodeadas en strings arbitrarios.
- **`workflowStateSchema` & `formatWorkflowSchemaForSystemPrompt()`**: Máquina de estados estricta definida en Zod con `workflowStateNameSchema` (`'analize' | 'speak' | 'navigate' | 'interaction'`), `workflowStateStatusSchema` (`'pending' | 'ready' | 'done' | 'blocked'`) y campos obligatorios descritos con `.describe()` sin duplicar descripciones (`name`, `status`, `transition`, `goal`, `requirements`, `limits`, `tools`). `transition` es `WorkflowStateName | null` con `.refine()` prohibiendo `transition === name` (`null` si permanece en `name`, o un `stateName` distinto al avanzar). `resolveSystemInstruction()` inyecta el esquema abstracto generado por `formatWorkflowSchemaForSystemPrompt()`, mientras `OffscreenAssistantUca` mantiene `workflowStateMachine` (`DEFAULT_WORKFLOW_STATES`) e inyecta `[MAQUINA DE ESTADOS]` en cada turno de exploración.
- **`sessionSchema` / `ConversationSession`**: Mantiene y persiste en `Storage` (`ASSISTANT_SESSION_STORAGE_KEY`) el estado continuo de la sesión (`id`, `goal`, `navigationSessionId`, `status`: `'analize' | 'speak' | 'navigate' | 'interaction'`, `workflow`: `WorkflowStateMachine`, `timestamp`, `summary?`, `dialogs`), hidratándolo en arranque y unificando `status` con `workflow.current`. En cada turno, `buildSessionContextBlock` inyecta `[SESIÓN DE ASISTENTE]` + `[MAQUINA DE ESTADOS]` con `current`, `statuses` y `active: { goal, requirements, limits }`, mientras el LLM responde únicamente con el delta `{ sessionId, speech, chat, state: { name, status, transition }, timestamp }`.
- **`assistantResponseSchema` / `AssistantResponse` / `buildAssistantResponseJsonSchema`**: Salida estructurada de Gemini Nano (`responseConstraint`) mediante JSON Schema canónico estricto (OpenAPI/JSON Schema Draft) con orden de claves para GBNF y desacoplamiento total en `schema.mts` (sin importar UCAs o Capabilities hijas ni esquemas de herramientas de navegación/DOM):
  1. `sessionId`: Identificador activo de la sesión.
  2. `speech`: Texto oral 100% limpio (fonético, números en palabras, sin markdown ni sintaxis visual) con duración mínima objetivo de 3 segundos (~12–24 palabras en 2 frases fluidas con comas prosódicas) para streaming inmediato a Piper VITS.
  3. `chat`: Reflejo visual breve en Markdown del mismo mensaje, intención y datos de `speech` (sin contradecirlo, añadir criterios no mencionados ni cambiar de persona) para renderizar en la interfaz del chat.
  4. `state` + `requirements`: Turno de máquina de estados `{ name, status, transition }` (`analize | speak | navigate | interaction`) más `requirements` estructurados con enums canónicos en inglés (`operation`: `buy | rent | new_build | investment`, `buildingType`: `new_build | resale | indifferent`, `constructionPhase`: `off_plan | under_construction | key_ready`, `condition`: `renovated | good | needs_renovation`, colocando `{ type: 'null' }` primero en los `anyOf` nulables para evitar alucinación por defecto de `rent`/`under_construction`/`minPrice: 0`) y valores de texto libre (`propertyTypes`, `zones`, `mustHave`, `dealBreakers`, `lifestyleNotes`, `commonAmenities`, `orientation`) estrictamente en el idioma de la sesión (nunca traducidos al inglés). Cuando `transitionAvailable: true` hacia `navigate` o `interaction`, prohíbe preguntas de seguimiento en `speech`/`chat`, y reserva `'analize'` para consultas explícitas de datos guardados o RAG. `OffscreenAssistantUca` rastrea `turnOriginWorkflowState`, `isTurnIntentPending` e `isPipClosed`: `resolveWorkflowTurnTargets` evalúa la inversión únicamente contra `turnOriginWorkflowState` (evitando re-disparar `navigate` cuando el modelo pide `transition: 'speak'`), `handleVoiceSpoken` no retorna a `'speak'` mientras `isTurnIntentPending` sigue activo, `compactRequirementsRecord` descarta precios `0` y duplica menos `zones`, y `pip_cerrado` / `isExploring: false` limpian colas residuales (`pendingTabEventPrompt`, `pendingDomFeedback`). Los turnos de feedback / Setup (`isFeedbackTurn: true` o `suppressNavigationIntent: true`) resuelven `ASSISTANT_FEEDBACK_JSON_SCHEMA` (`{ sessionId, speech, chat, timestamp }` compacto sin `state`/`requirements` en GBNF).
  5. `timestamp`: Marca temporal del turno.
- **Eventos Desacoplados de Navegación, DOM bajo Demanda y UserData (`navigation.session`, `navigation.changed`, `page-interaction.call` / `page-interaction.catalog`, `user-data.result`, `dom.changed`)**:
  - `handleNavigationSessionChanged` (`@onStorageChanged('navigation.session')`): sincroniza `navigationSession` (con `openTabs`) en `disposition` permitiendo inyectar `[PESTAÑAS ABIERTAS (N)]` en `buildSessionContextBlock()`.
  - `handleNavigationChanged` (`@onStorageChanged('navigation.changed')`): recibe `{ url, title, timestamp, tabId, windowId, status, eventType }`, actualiza la memoria contextual mediante un `llm.append` compacto cuando cambia URL/pestaña sin estar esperando acción, incrementa `domInspectEventId` cuando `shouldRequestDom` es verdadero (emitiendo `page-interaction.call` -> `inspect_page` para la pestaña cargada), reconoce explícitamente `eventType: 'pip-selected'` preservando `pageActionCatalog` y reaccionando con `ASSISTANT_PIP_SELECTED_FEEDBACK_INSTRUCTION`, y ante cierres (`status: 'closed'`) o cambios manuales de foco (`status: 'left'` / `'tab-switched'`) emite un aviso proactivo preguntando al usuario.
  - `handleDomChanged` (`@onStorageChanged('dom.changed')`) y `handlePageInteractionCatalog` (`@onStorageChanged('page-interaction.catalog')`): comparten `buildDomUpdatePatch()` para actualizar `pageActionCatalog`, sincronizar workflow (`markNavigateDone: true`) e iniciar inferencia descriptiva o `llm.append`; al finalizar `voice.spoken` sin navegación pendiente, la máquina retorna limpiamente a `'speak'`.
  - `handleUserDataResult` (`@onStorageChanged('user-data.result')`): consume resultados RAG/datos (`payload.operation` + `payload.summaryText` para `query_advisor_knowledge`, `query_properties`, `build_user_report`; ignorando `save_requirements` y `save_user_data`), los inyecta en `OffscreenLlmUca` vía `llm.append` y retorna el workflow de `'analize'` a `'speak'`.
  - **Orquestación Push Opción A hacia `OffscreenDispatcherUca` (`resolveWorkflowWebMcpTools`)**: Al confirmarse `workflow.transitioned`, `buildActionsDispatchPayload` lee `machine.states[stateName].tools`, resuelve únicamente los descriptores WebMCP autorizados del idioma de sesión desde `DEFAULT_NAVIGATION_TOOLS`, `DEFAULT_PAGE_INTERACTION_TOOLS`, `DEFAULT_USER_DATA_TOOLS` y `DISPATCHER_BUILTIN_STORAGE_TOOLS` adjuntando `targetEvent` (`navigation.call`, `page-interaction.call`, `user-data.call`), y los empuja como `{ workflowState, tools }` en el payload hacia `dispatcher.navigate` / `dispatcher.interact` / `dispatcher.analyze`.
- **Compilador y formateador de contexto (`constants.mts` y `AssistantUca`)**:
  - `resolveSystemInstruction(lang)`: Compila el `systemPrompt` estático para `LanguageModel.create()` preservando la KV-Cache de Chrome con cabeceras idiomáticas localizadas, reglas libres de ejemplos concretos hardcodeados y manuales unificados (`formatNavigationToolsForPrompt` + `formatDomToolsForPrompt`) en formato `{"name":"...","args":{...}}`:
    1. Capacidades operativas de Navegación y DOM suministradas por `NavigationUca` y `Dom` sin ejemplos de consultas o botones específicos que induzcan sesgo.
    2. Contrato imperativo de salida JSON estructurada (`DEFAULT_OUTPUT_FORMAT_INSTRUCTIONS`) exigiendo acción inmediata con `{"name": "...", "args": {...}}` cuando el usuario pida buscar, navegar o interactuar con la página, y `actions: []` en diálogo sin acción.
  - `resolveInitialPrompts(lang)` (`DEFAULT_INITIAL_PROMPTS`): Arrays vacíos (`es: []`, `en: []`) sin turnos few-shot hardcodeados (eliminando sesgos como búsquedas de ejemplo o saludos precocinados), apoyándose íntegramente en la gramática GBNF (`buildAssistantResponseJsonSchema`) y el contrato estructural.
  - Parámetros de muestreo calibrados: `DEFAULT_ASSISTANT_TEMPERATURE = 0.62` y `DEFAULT_ASSISTANT_TOP_K = 30` propagados a través de `LlmUca` y `PromptApiUca` junto a `responseConstraint` nativo (`buildAssistantResponseJsonSchema`) de Gemini Nano para maximizar riqueza expresiva y espontaneidad sin pérdida de validez estructural.
  - `formatSessionContext(session, options)`: Formatea el contexto de turno con poda deslizante para evitar degradación de latencia o agotamiento de cuota.

## Innate System Directives (`DEFAULT_SYSTEM_INSTRUCTIONS`)
- Custodiadas de forma innata y desacoplada en `constants.mts` por idioma (`es`, `en`, `de`, `fr`, `ja`), compiladas a partir de `DEFAULT_ASSISTANT_RULES` y resueltas dinámicamente mediante `resolveSystemInstruction(lang)`.
- Diseñadas bajo principios cognitivos ontológicos abstractos y sin determinismos procedurales ni listas negativas de palabras:
  1. **Inmediatez comunicativa y dialéctica directa**: Entrar al grano desde la primera palabra sin saludos huecos, rodeos diplomáticos ni tono de folleto; lenguaje cercano de tú a tú combinado con rigor práctico de consultor y tasador.
  2. **Preservación léxica y toponímica**: Fidelidad absoluta a nombres propios, términos geográficos y barrios sin diacríticos ajenos.
  3. **Riqueza léxica viva y criterio técnico**: Vocabulario preciso de obra, calle y tasación (luz, altura de planta, bajantes, cuadro eléctrico, fachada/ITE, ascensor, entorno barrial, tasación bancaria y Euríbor).
  4. **Pensamiento situado y verificación activa**: Contraste continuo de ofertas reales mediante navegación/búsqueda y consulta RAG de fuentes oficiales antes de validar precios.
  5. **Adaptabilidad situacional**: Asimilación orgánica de interrupciones o pausas con serenidad y espontaneidad humana.
  6. **Claridad numérica y fonética (Piper VITS)**: En `speech`, 14–26 palabras en 2–3 cláusulas con comas para marcar respiración VITS (sin micro-frases huérfanas iniciales ni eco en primera persona de la petición del usuario cuando se emite `action_intent`), cantidades, plantas y porcentajes en palabras completas y siglas/unidades habladas (`euríbor`, `metro cuadrado`, `Cipe`), reservando dígitos para el espejo visual breve `chat` (1–2 líneas sin viñetas ni ejemplos numéricos hardcodeados).
  7. **Integridad acústica y cercanía sin etiquetas artificiales**: Lenguaje exclusivamente oral sin sintaxis visual, markdown, símbolos ni paréntesis en `speech`, y prohibición estricta de mencionar modelos, IA, hardware o algoritmos en todos los idiomas (`limits` de `DEFAULT_ASSISTANT_RULES`). SetupUca solo envía policy/intent/language, sin inyectar prompts técnicos.

## Scopes
- **`./engine` (`AssistantUca`)**:
  - Corre en el Service Worker.
  - Inerva `LlmUca`, `EngineNavigationUca`, `Dom` y `Communication`.
  - Sincronización de Navegación a Session Storage: `@onDispositionChanged('navigationSession')` reacciona a los snapshots de sesión emitidos por `EngineNavigationUca` y pulsa `CommunicationSignalType.SET` (`event: 'navigation.session'`) hacia Session Storage para consumo por Offscreen.
  - Recibe el stream transformado de LLM (`llm.streamed`) mediante un handler estrictamente minimalista (`handleLlmStreamed`), delegando el stream directamente a `Communication` (`CommunicationSignalType.SET` con `{ event: 'assistant.stream', stream: chatStream }`) para su persistencia en Session Storage y consumo por Document PiP, sin bucles manuales de drenaje, sin WritableStream de sincronización, sin acumulación.
  - Cumple estrictamente la regla 1 Handler = 1 Pulso / Cero pulsos directos vía decoradores causales y contadores monotónicos primitivos en todos los verbos de entrada y reacciones al LLM:
    - `handleCheckSuitability`: actualiza únicamente `suitability` y `suitabilityCheckId` en `disposition`; `@onDispositionChanged('suitabilityCheckId')` emite `SignalType.SUITABILITY` y sincroniza `assistant.suitability` en `Communication`.
    - `handleConfigure`: actualiza atómicamente `listenLanguage`, `systemInstruction`, `initialPrompts`, `configuredPolicy`, `configuredIntent` y `configureRequestId` con 0 pulsos directos; `@onDispositionChanged('configureRequestId')` emite `LlmSignalType.CONFIGURE`.
    - `handleDownload`: actualiza `status: 'downloading'`, `downloadModel` y `downloadRequestId`; `@onDispositionChanged('downloadRequestId')` emite `LlmSignalType.DOWNLOAD`.
    - `handlePrepare`: actualiza en una única llamada `updateDisposition` (`status: 'preparing'`, `systemInstruction`, `initialPrompts`, `sessionRequested: true`, `sessionRequestId`) con 0 pulsos directos, delegando en `@onDispositionChanged('sessionRequestId')` la emisión atómica de `llm.create-session`. Al recibir `llm.session-created`, transiciona a `status: 'ready'`, emitiendo `assistant.ready` tras confirmar la sesión creada y calentada.
    - `handleThink` / `handleSpeak` / `handleAppend`: mutan exclusivamente la disposición (`thinkRequestId`, `speakRequestId`, `appendRequestId`) delegando la emisión operativa (`LlmSignalType.STREAM`, `VoiceSignalType.SPEAK`, `LlmSignalType.APPEND`) a decoradores `@onDispositionChanged`.
    - `handleLlmResponse`: actualiza `status: 'speaking'`, `speechText`, `thoughtResult` y `responseId` con 0 pulsos directos; `@onDispositionChanged('responseId')` emite `SignalType.RESPONSE`.
    - `handleLlmCall`: actualiza únicamente `lastCall: callResult` en la disposición; `@onDispositionChanged('lastCall')` emite `SignalType.CALL` (`onLastCallEmit`) y despacha la acción de navegación (`onLastCallChanged`).
    - `handleLlmError`: actualiza la disposición (`status: 'waiting'`, `sessionRequested: false`, `lastError`) con 0 pulsos directos; `@onDispositionChanged('lastError')` emite `SignalType.ERROR` y `@onDispositionEqual('status', 'waiting')` emite `SignalType.WAITING`.
    - `handleLlmStatus`: actualiza la disposición (`availableResult`, `availableSyncId`, condicionalmente `status: 'ready'`) con 0 pulsos directos; `@onDispositionPresent('availableResult')` emite `SignalType.AVAILABLE` y `@onDispositionChanged('availableSyncId')` emite `CommunicationSignalType.SET` (`assistant.available`).
    - `handleLlmProgress`: actualiza la disposición (`progressResult`, condicionalmente `status: 'downloaded'`) con 0 pulsos directos; `@onDispositionPresent('progressResult')` emite `SignalType.PROGRESS` y `@onDispositionChanged('progressResult')` emite `CommunicationSignalType.SET` (`assistant.progress`).
    - `onStatusReady`: desacoplado en métodos independientes de 1 pulso (`onStatusReady` para `SignalType.READY` y `onStatusReadySync` para `CommunicationSignalType.SET`).
- **`./engine/offscreen` (`OffscreenAssistantUca`)**:
  - Corre en el documento Offscreen con acceso completo al DOM Window (Prompt API nativo o WASM).
  - Inerva `OffscreenLlmUca`, `Communication`, `OffscreenHearingUca`, `OffscreenVoiceUca`, `OffscreenDom` y `OffscreenSummarizer`.
  - **Memoria de Sesión Persistente (`Storage` + `Summarizer`)**: Persiste cada turno de diálogo (`conversationTurns` en `nhiko.assistant.session.memory` vía `@nhiko/capability-storage/facade`) y los hidrata al arrancar (`onReady`). Cuando `llm.quota` supera el 80% (`ratio >= 0.8`) o hay `overflow`, `OffscreenAssistantUca` envía el resumen previo y los turnos recientes a `OffscreenSummarizer` (`summarizer.summarize`), guarda el resumen resultante en `Storage`, rota la sesión limpia con `cloneFromBase: true`, e inyecta `[RESUMEN DE SESIÓN PREVIA]: ...` vía `llm.append` al confirmarse `llm.session-created`.
  - **Encapsulación Autónoma de Voz en Assistant**: `OffscreenAssistantUca` es el único responsable de configurar y preparar sus propios motores de voz (`OffscreenVoiceUca`). Al iniciar la descarga del modelo (`@onDispositionEqual('status', 'downloading')`), preparación (`@onDispositionEqual('status', 'preparing')`), al alcanzar `status === 'ready'` (`@onDispositionEqual('status', 'ready')`) o al mutar el idioma de escucha (`@onDispositionChanged('listenLanguage')`), emite de forma reactiva e independiente `VoiceSignalType.SETUP` (`voice.setup`) con `{ lang }`, precargando la voz Piper ONNX en paralelo durante la descarga y adquisición de sesión LLM para erradicar cualquier retraso de arranque en frío (3s), y gobernado por la guarda de deduplicación `configuredVoiceLanguage` en `disposition.aim.body` que previene la reconfiguración y llamadas redundantes a `piper.prepare` tras cada turno conversacional, reinicializándose únicamente ante fallos de voz (`lastVoiceError`) o nueva configuración explícita (`assistant.configure`). Desacopla completamente la página de Setup de cualquier lógica o driver de voz y permite que diferentes variantes de asistente gestionen su propia configuración acústica.
  - Mapea de forma unificada `communication.changed` delegando a handlers independientes decorados con `@onStorageChanged(SignalType.<EVENT>)` (`check-suitability`, `configure`, `download`, `prepare`, `listen`, `think`), `dom.actions` y `navigation.session`, los cuales filtran en O(1) y desenvuelven automáticamente su payload tipado en `signal.value` garantizando compatibilidad con el despachador de puerto único de `uca-core`.
  - **Sincronización Ligera de Navegación (`navigationChanged`) y DOM Bajo Demanda (`DOMChanged`)**: `@onStorageChanged('navigation.changed')` inyecta vía `LlmSignalType.APPEND` el objeto ligero de navegación cuando cambia la pestaña/URL y solicita `navigation.get-dom` solo si `Assistant` esperaba una acción; `@onStorageChanged('dom.changed')` procesa el DOM resumido con `Summarizer` decidiendo en `Assistant` cuándo inferir (`think`) y cuándo hacer `append`. `OffscreenAssistantUca` aísla además sus resúmenes de sesión con `requestId: 'assistant-session-memory'`.
  - Al recibir `assistant.think`, ejecuta `handleThink` empaquetando el prompt en un `ReadableStream` con chunk final (`isFinal: true`) y despachándolo a `llm.stream` con intent `CONVERSATIONAL` para cumplir estrictamente el contrato consumidor de streams de `LlmUca.handleStream`.
  - Al recibir `assistant.listen`, emite `hearing.start` hacia `OffscreenHearingUca`. Si el asistente se encuentra en estado `speaking` o `thinking`, `handleListen` preserva el estado de locución activo en la disposición, garantizando que `@onDispositionEqual('status', 'listening')` no emita `hearing.feed-spoken` (`isSpeaking: false`) de forma prematura mientras la síntesis de voz física sigue en reproducción.
  - Recibe `hearing.stream` desde `OffscreenHearingUca` (`SileroVad` + `SpeechRecognition`) ya limpio y purgado de eco acústico. `handleHearingStream` inspecciona el flujo en tiempo real mediante `bargeInInspector` (`TransformStream`), ramifica mediante `stream.tee()` y actualiza atómicamente la disposición (`pendingHearingLlmStream`, `pendingHearingUiStream`, `hearingStreamId`) con 0 pulsos directos, delegando en dos decoradores `@onDispositionChanged('hearingStreamId')` independientes la emisión uní-pulso de `llm.stream` y `assistant.transcript` (`CommunicationSignalType.SET`).
  - **Invariante Cero Variables de Clase, Estado en Disposition, Single Return y 1 Handler = 1 Pulso sin Excepciones**: Todo el estado de `AssistantUca` y `OffscreenAssistantUca` reside exclusivamente en `disposition.aim.body` (`status`, `listenLanguage`, `systemInstruction`, `initialPrompts`, `configuredVoiceLanguage`, `voiceSetupRequestId`, `configureRequestId`, `downloadRequestId`, `sessionRequestId`, `thinkRequestId`, `speakRequestId`, `hearingStartRequestId`, `hearingStreamId`, `llmStreamedId`, `interrupted`, `activeStreamAbortController`, `hasIntroduced`, `spokenTimestamp`, `lastVoiceError`, `lastCall`), inicializado desde `DEFAULT_ASSISTANT_BODY` y actualizado estrictamente vía `this.updateDisposition({ ... })`. Ningún decorador `@onDisposition*` vuelve a llamar `updateDisposition` y ningún método mezcla `updateDisposition` con `this.pulse` ni contiene retornos tempranos (`return;`).
  - **Puente Cross-Context de Acciones hacia Communication**: `@onDispositionChanged('lastCall')` reacciona de forma reactiva a las llamadas a herramientas emitidas por el LLM en Offscreen emitiendo `CommunicationSignalType.SET` (`event: 'assistant.call'`) hacia Session Storage, permitiendo que `Engine` (Service Worker) reciba y ejecute la navegación en `EngineNavigationUca` sin acceso directo de Offscreen a `chrome.tabs`.
  - Cuando un delta trae `bargeIn: true`, `interruptAssistantSpeech` evalúa si el asistente es interrumpible (`status === 'speaking' || status === 'thinking' || status === 'ready'`). Si lo es, actualiza la disposición (`interrupted: true`, `status: 'listening'`). El decorador `@onDispositionEqual('interrupted', true)` reacciona de forma idempotente emitiendo un único pulso `voice.stop` (y en método desacoplado `onDispositionInterruptedCancelLlm` emite `llm.cancel`), y `@onDispositionEqual('status', 'listening')` notifica `hearing.feed-spoken` (`isSpeaking: false`), silenciando a Piper instantáneamente en DAC (< 1 ms). La recepción de `voice.stopped` en `handleVoiceStopped` restablece limpiamente `interrupted: false`. Además, `handleLlmStatus` preserva los estados conversacionales activos (`downloading`, `preparing`, `speaking`, `listening`, `thinking`), impidiendo que el cese de generación del LLM sobrescriba prematuramente el estado a `'ready'` mientras Piper reproduce audio o se calienta la sesión.
  - Al recibir `llm.streamed`, `handleOffscreenLlmStreamed` transiciona `status: 'thinking'` (preservando `assistant.speaking` para el arranque físico DAC en `handleVoiceSpeaking` mientras habilita el corte por `interruptAssistantSpeech` y asegura la transición limpia `'thinking'/'speaking' -> 'listening'` en `handleVoiceSpoken`), bifurca los streams ya demultiplexados por `StreamTransformer` (`payload.speechStream` y `payload.chatStream`, o con `payload.stream.tee()`) y realiza una única mutación atómica `updateDisposition` (`status: 'thinking'`, `pendingVoiceStream`, `pendingPipStream`, `pendingHearingFeedStream`, `llmStreamedId`), delegando en tres decoradores `@onDispositionChanged('llmStreamedId')` independientes el despacho estricto de 1 pulso por decorador:
    - Decorador 1 (`onLlmStreamedToVoice`): `voice.stream` (`VoiceSignalType.STREAM`) compartiendo `voiceStream` con `OffscreenVoiceUca`.
    - Decorador 2 (`onLlmStreamedToPip`): `assistant.stream` (`CommunicationSignalType.SET`) compartiendo `pipStream` hacia Document PiP / UI vía `Communication`.
    - Decorador 3 (`onLlmStreamedToHearingFeed`): `hearing.feed-stream` (`HearingSignalType.FEED_STREAM`) compartiendo `hearingStream` con `OffscreenHearingUca` para puerta Half-Duplex y cancelador léxico de eco.
    - Recepción desacoplada de herramientas (`llm.call` -> `handleLlmCall`): `OffscreenAssistantUca` no lee ni interpreta `payload.actions` en `handleOffscreenLlmStreamed` (manteniendo estrictamente 1 `updateDisposition` por handler); cuando `OffscreenLlmUca` resuelve `actions` y emite `llm.call` (`{ callId, name, args, tool, arguments }`), `handleLlmCall` actualiza `lastCall` y `@onDispositionChanged('lastCall')` (`onOffscreenLastCallChanged`) puentea `assistant.call` hacia Session Storage vía `Communication`.
    - Cada UCA consumidora gobierna su propio dominio de acción, lectura y transforms sin bucles de sincronización manual.
    - El decorador `@onDispositionEqual('status', 'speaking')` notifica complementariamente `hearing.feed-spoken` (`isSpeaking: true`) cuando la locución es por texto discreto (`handleSpeak`), mientras que la señal hacia páginas `assistant.speaking` (`CommunicationSignalType.SET`) se despacha reactivamente desde `handleVoiceSpeaking` en el instante milimétrico en que el audio físico comienza a sonar en el DAC (`voice.speaking` <- `piper.speaking`), erradicando cualquier desfase entre el cambio visual de la UI y el sonido real.
    - Al completarse la locución (`voice.spoken`), `handleVoiceSpoken` actualiza la disposición (`status: 'listening'`, `hasIntroduced: true`, `spokenTimestamp`) con cero pulsos directos; `@onDispositionChanged('spokenTimestamp')` emite estrictamente 1 pulso `assistant.spoken` y `@onDispositionEqual('status', 'listening')` emite `hearing.feed-spoken` (`isSpeaking: false`), reanudando `speech-recognition.resume` tras el periodo de reverberación de la sala y garantizando la eliminación completa del bucle de auto-escucha y eco acústico.
    - **Propagación Dinámica de Presentación y Filtro Anti-Greeting**: Al despachar `llm.stream` en `handleHearingStream`, `resolveContextualSystemInstruction()` inyecta dinámicamente la directiva de estado `[ESTADO CONVERSACIONAL CRÍTICO]` (extraída de `conversationalStateSchema` vía `.describe()`) prohibiendo terminantemente volver a decir "Hola, soy Niko" o presentarte si `hasIntroduced: true`. Complementariamente, `handleOffscreenLlmStreamed` canaliza `speechStream` y `chatStream` a través de `createAntiGreetingTransformStream()`, podando cualquier prefijo repetitivo remanente (`/^Hola,?\s+soy Niko/i`) para erradicar el contagio de saludos en SLMs locales.
- **`./pages` (`PagesAssistantUca`)**:
  - Corre en páginas de la extensión (ej. Setup o futuro PiP).
  - Inerva `Communication` y actúa como puente desacoplado hacia `OffscreenAssistantUca`.
  - Mapea de forma unificada `communication.changed` multiplexando eventos de Session Storage (`assistant.suitability`, `assistant.progress`, `assistant.available`, `assistant.ready`, `assistant.stream`, `assistant.speaking`, `assistant.response`, `assistant.spoken`) soportando tanto `payload.event` como `payload.key` para deltas de streaming. Emite `assistant.speaking` y `assistant.spoken` al cambiar el estado de locución en Offscreen.
