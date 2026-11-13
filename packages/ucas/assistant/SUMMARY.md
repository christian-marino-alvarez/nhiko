# Assistant UCA (`@nhiko/uca-assistant`)

- **Kind**: UCA (`Uca<AssistantBody>`)
- **ID**: `assistant` (Engine) / `offscreen-assistant` (Offscreen)
- **Package**: `@nhiko/uca-assistant`
- **Source Files**: `src/engine/index.mts`, `src/engine/offscreen.mts`, `src/pages/index.mts`, `src/constants.mts`, `src/schema.mts`, `src/types.mts`
- **Scopes**: Engine / Offscreen / Pages (`./engine`, `./engine/offscreen`, `./pages`, `./constants`, `./types`, `./schema`)
- **Catalogs**:
  - `Communication` (`@nhiko/capability-communication/engine` / `engine/offscreen` / `pages`)
  - `OffscreenBrainUca` (`@nhiko/uca-brain/engine/offscreen`, en Offscreen)
  - `OffscreenReflexUca` (`@nhiko/uca-reflex/engine/offscreen`, en Offscreen)
  - `LlmUca` (`@nhiko/uca-llm/engine`)
  - `NavigationUca` (`@nhiko/uca-navigation/engine`)
  - `Dom` (`@nhiko/capability-dom/engine` / `engine/offscreen`)
  - `OffscreenHearingUca` (`@nhiko/uca-hearing/engine/offscreen`, en Offscreen)
  - `OffscreenVoiceUca` (`@nhiko/uca-voice/engine/offscreen`, en Offscreen)
- **Core Dependency**: `@christian-marino-alvarez/uca-core@^0.1.3`, `@nhiko/capability-communication@*`, `@nhiko/capability-dom@*`, `@nhiko/capability-tabs@*`, `@nhiko/uca-brain@*`, `@nhiko/uca-reflex@*`, `@nhiko/uca-llm@*`, `@nhiko/uca-navigation@*`, `@nhiko/uca-hearing@*`, `@nhiko/uca-voice@*`
- **AIM**: Gestionar las acciones, habla, navegación y pensamiento del asistente cognitivo tanto en Engine como en Offscreen (desacoplando en Brain Sistema 2 y Reflex Sistema 1 con cálculo agnóstico de peso de inferencia `calculatePromptWeight`) y Pages (proxy reactivo vía Session Storage), inervando tanto a NavigationUca (macro-navegación web) como a Dom (interacción directa y filtros en página)

## Catalogs
- `Communication` (`@nhiko/capability-communication/engine`, `engine/offscreen` o `pages`)
- `OffscreenBrainUca` (`@nhiko/uca-brain/engine/offscreen`, en Offscreen)
- `OffscreenReflexUca` (`@nhiko/uca-reflex/engine/offscreen`, en Offscreen)
- `LlmUca` (`@nhiko/uca-llm/engine`)
- `NavigationUca` (`@nhiko/uca-navigation/engine`)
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
- `'navigating'`: Asistente ejecutando una redirección o navegación de página.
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
- `SignalType.NAVIGATE` = `"assistant.navigate"`
- `SignalType.LISTEN` = `"assistant.listen"`
- `SignalType.APPEND` = `"assistant.append"`
- `LlmSignalType.SESSION_CREATED` = `"llm.session-created"`
- `LlmSignalType.RESPONSE` = `"llm.response"` (recibe la respuesta no-stream del lead-in en Turno 1)
- `LlmSignalType.STREAMED` = `"llm.streamed"` (reemplaza a stream-chunk, consumiendo ReadableStream transformado)
- `NavigationSignalType.NAVIGATED` = `"navigation.navigated"`
- `NavigationSignalType.LOADED` = `"navigation.loaded"`
- `NavigationSignalType.SNAPSHOT_RESULT` = `"navigation.snapshot-result"`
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
- `SignalType.NAVIGATING` = `"assistant.navigating"`
- `SignalType.NAVIGATED` = `"assistant.navigated"`
- `SignalType.LISTENING` = `"assistant.listening"`
- `SignalType.LISTENED` = `"assistant.listened"`
- `SignalType.CALL` = `"assistant.call"`
- `SignalType.ERROR` = `"assistant.error"`
- `NavigationSignalType.NAVIGATE` = `"navigation.navigate"`
- `NavigationSignalType.SEARCH` = `"navigation.search"`
- `NavigationSignalType.SNAPSHOT` = `"navigation.snapshot"`
- `HearingSignalType.FEED_SPOKEN` = `"hearing.feed-spoken"`
- `LlmSignalType.INFER` = `"llm.infer"` (despacha inferencia puntual no-stream para Turno 1 en misma sesión)
- `LlmSignalType.STREAM` = `"llm.stream"`
- `LlmSignalType.CREATE_SESSION` = `"llm.create-session"`

## Cognitive Session & Structured Output Schemas
- **`rulesSchema` / `RulesConfig`**: Define la personalidad y directivas ontológicas del asistente (`assistantName`, `role`, `tone`, `rules`, `limits`, `tools` WebMCP). Despojado de supedición a páginas o portales específicos, determinismos procedurales y ejemplos rígidos: el rol se concibe como un compañero humano cercano y cómplice que camina al lado de la persona, con tono profundamente humano, cálido, sereno y sobrio, sin fórmulas ceremoniales ni muletillas corporativas ("perfecto", "genial", "estoy aquí para..."), cubriendo exclusivamente el comportamiento y las limitaciones del asistente. Incluye directivas y límites estrictos contra disclaimers de IA (prohibición de definirse como modelo de lenguaje o IA) y prohibición de negar conectividad o control del navegador (mandato de usar herramientas activas `navigate`, `search`, `fill_input`, `filter_page`).
- **`contextualRulesSchema` / `ContextualRules` & `conversationalStateSchema`**: Esquemas ontológicos con directivas y reglas cognitivas dinámicas gobernadas mediante `.describe()`. Centralizan las directivas de geolocalización, estado conversacional (`hasIntroduced`), ventanas abiertas (`managedWindows`) y pestañas abiertas (`openTabs`). La función `resolveContextualSystemInstruction` extrae e inyecta dinámicamente estas reglas leyendo directamente los metadatos `.describe()` (`.description`) de los esquemas (`navigationGeolocationSchema`, `conversationalStateSchema`, `navigationWindowInfoSchema`, `navigationOpenTabSchema` y `contextualRulesSchema`), erradicando directivas hardcodeadas en strings arbitrarios.
- **`sessionSchema` / `ConversationSession`**: Mantiene el estado continuo de la conversación (`time` ISO, `lastDialog`, `summary`, `goal`, `actionsDone`).
- **`navigationSessionSchema` / `NavigationSession`**: Contexto web de la pestaña y ventana activas (`sessionId`, `urlsVisited`, `currentUrl`, `tabId`, `windowId`, `managedWindows`, `openTabs`, `geolocation`). Integra de forma reactiva la geolocalización viva provista por `NavigationUca` (`city`, `region`, `country`, `timezone`, `source`), así como las ventanas y todas las pestañas abiertas descubiertas al arrancar (`openTabs`) para permitir foco (`focus`) o apertura de ventanas (`open_window`), inyectándolas dinámicamente en el contexto situacional de turno (`formatSessionContext`).
- **`assistantResponseSchema` / `AssistantResponse` / `ASSISTANT_RESPONSE_JSON_SCHEMA`**: Salida estructurada de Gemini Nano (`responseConstraint`) mediante JSON Schema canónico estricto (OpenAPI/JSON Schema Draft) con orden de claves para GBNF:
  1. `speech`: Texto oral 100% limpio (fonético, números en palabras, sin markdown ni sintaxis visual) para streaming inmediato a Piper VITS.
  2. `chat`: Texto visual enriquecido en Markdown para renderizar en la interfaz del chat.
  3. `actions`: Array estructurado de acciones WebMCP a ejecutar (`tool`, `params`), integrando el catálogo dual: navegación web macro (`navigate`, `open_tab`, `search`, `snapshot`, `scroll`, `back`, `reload`, `focus`, `open_window`, `close_tab`, `close_tabs`, `get_tabs`, `get_windows`) e interacción micro en el DOM de la página activa (`click_element`, `fill_input`, `select_option`, `filter_page`, `inspect_page`).
- **Catálogo de Acciones en Página (`pageActionCatalog` / `dom.actions`)**:
  - `AssistantBody.pageActionCatalog`: `AssistantUca` reacciona de forma continua a `dom.actions` (emitido por `EngineDom` al detectar que una página externa ha completado su carga o tras una inspección).
  - Al actualizarse, `OffscreenAssistantUca` inyecta de inmediato mediante append reactivo en streaming (`LlmSignalType.STREAM`) un bloque formateado con `formatPageCatalogForPrompt(catalog)` indicando los botones pulsables (`clickable`), campos para escribir (`fillable`), filtros inmobiliarios disponibles (`filters`) y tarjetas de viviendas listadas en pantalla (`listings`). De este modo, Gemini Nano sabe en todo momento qué acciones exactas puede ejecutar en la página activa.
- **Consciencia Dinámica de Pestañas Abiertas (`lastInjectedTabsSummary`)**:
  - Al recibir actualizaciones de `NavigationSession` con `openTabs`, `OffscreenAssistantUca` extrae un resumen compacto con IDs, títulos y URLs.
  - Al cambiar `lastInjectedTabsSummary`, el decorador `@onDispositionChanged('lastInjectedTabsSummary')` inyecta mediante append reactivo en streaming (`LlmSignalType.STREAM`) la notificación `[Navegador: Pestañas abiertas en el navegador: ...]`, asegurando que Gemini Nano disponga en todo momento de la lista real y actualizada de pestañas abiertas para responder consultas o invocar `focus` con precisión.
- **Compilador y formateador de contexto (`constants.mts`)**:
  - `compileSystemPrompt(rules, lang)`: Compila el `systemPrompt` estático para `LanguageModel.create()` preservando la KV-Cache de Chrome con cabeceras idiomáticas localizadas, consumiendo directamente las herramientas de las cuales `NavigationUca` es OWNER único (`formatNavigationToolsForPrompt` / `getNavigationTools`) y las herramientas de las cuales `Dom` es OWNER único (`formatDomToolsForPrompt` / `getDomTools`), sin duplicación de definiciones en `rules.tools`, regla de coherencia imperativa Acción-Habla y contrato estricto de salida JSON estructurada (`DEFAULT_OUTPUT_FORMAT_INSTRUCTIONS` / `resolveOutputFormatInstruction`).
  - `resolveInitialPrompts(lang)`: Provee ejemplares conversacionales Few-Shot nativos (`initialPrompts`) neutrales y sin sesgo ni URLs fijas de portales ("Fotocasa"), articulando el habla oral cercana en grupos fónicos de 7–12 palabras con comas prosódicas, ejemplificando explícitamente que los saludos y preguntas conversacionales mantienen `actions: []`, que las acciones de navegación (`search`, `navigate`) solo se activan ante peticiones expresas del usuario, y proveyendo un ejemplar de foco con `focus` y `params: { query: '...' }`.
  - Parámetros de muestreo calibrados: `DEFAULT_ASSISTANT_TEMPERATURE = 0.62` y `DEFAULT_ASSISTANT_TOP_K = 30` propagados a través de `LlmUca` y `PromptApiUca` junto a `responseConstraint` nativo (`ASSISTANT_RESPONSE_JSON_SCHEMA`) de Gemini Nano para maximizar riqueza expresiva, conectores orales y espontaneidad sin pérdida de validez estructural.
  - `formatSessionContext(session, nav, options)`: Formatea el contexto de turno con poda deslizante (sliding window, máx. 3 URLs y 3 acciones) para evitar degradación de latencia o agotamiento de cuota.

## Innate System Directives (`DEFAULT_SYSTEM_INSTRUCTIONS`)
- Custodiadas de forma innata y desacoplada en `constants.mts` por idioma (`es`, `en`, `de`, `fr`, `ja`), compiladas a partir de `DEFAULT_ASSISTANT_RULES` y resueltas dinámicamente mediante `resolveSystemInstruction(lang)`.
- Diseñadas bajo principios cognitivos ontológicos abstractos y sin determinismos procedurales ni listas negativas de palabras:
  1. **Inmediatez comunicativa**: Ir al núcleo del mensaje con naturalidad y concisión, prescindiendo de fórmulas fijas, preámbulos o muletillas de apertura.
  2. **Preservación léxica y toponímica**: Fidelidad absoluta a nombres propios, términos geográficos y barrios sin diacríticos ajenos.
  3. **Riqueza léxica viva y sensorial**: Vocabulario preciso y evocador sobre luz (tamizada, sol de mañana, orientación mediodía), distribución arquitectónica (sin pasillos perdidos, techos altos, ventilación cruzada) y entorno barrial real, desterrando jerga publicitaria de portal.
  4. **Pensamiento situado y escucha profunda**: Vinculación empática y continua con el momento vital de la persona (trabajo, descansos, economía real) más allá de un mero filtrador de inmuebles.
  5. **Adaptabilidad situacional**: Asimilación orgánica de interrupciones o pausas con serenidad y espontaneidad humana.
  6. **Claridad numérica**: Verbalización íntegra de cantidades y superficies en palabras completas para síntesis fluida.
  7. **Integridad acústica y comportamiento 100% humano**: Lenguaje exclusivamente oral con puntuación estándar regulando las pausas de respiración VITS sin sintaxis visual, caracteres de marcado, símbolos ni paréntesis. Prohibición estricta de mencionar "modelo", "mi modelo", "hardware", "algoritmos" o tecnicismos en todos los idiomas (`limits` de `DEFAULT_ASSISTANT_RULES`); Nhiko debe actuar y comunicarse siempre como un compañero y amigo humano cercano. SetupUca solo envía policy/intent/language, sin inyectar prompts técnicos.

## Scopes
- **`./engine` (`AssistantUca`)**:
  - Corre en el Service Worker.
  - Inerva `LlmUca` y `Communication`.
  - Recibe el stream transformado de LLM (`llm.streamed`) mediante un handler estrictamente minimalista (`handleLlmStreamed`), delegando el stream directamente a `Communication` (`CommunicationSignalType.SET` con `{ event: 'assistant.stream', stream: chatStream }`) para su persistencia en Session Storage y consumo por Document PiP, sin bucles manuales de drenaje, sin WritableStream de sincronización, sin acumulación y con cero lectura o despacho de `actions` en el Asistente (delegadas íntegramente al dominio de `NavigationUca` vía `assistant.call`).
  - Cumple estrictamente la regla 1 Handler = 1 Pulso / Cero pulsos directos vía decoradores causales en todas las reacciones al LLM y navegación:
    - `handleLlmCall`: actualiza la disposición con `lastCall: callResult` y emite estrictamente 1 pulso `SignalType.CALL` (`assistant.call`), eliminando la emisión redundante simultánea de `SignalType.RESPONSE`.
    - `handleLlmError`: actualiza la disposición (`status: 'waiting'`, `lastError`) con 0 pulsos directos; `@onDispositionChanged('lastError')` emite `SignalType.ERROR` y `@onDispositionEqual('status', 'waiting')` emite `SignalType.WAITING`.
    - `handleLlmStatus`: actualiza la disposición (`availableResult`, condicionalmente `status: 'ready'`) con 0 pulsos directos; `@onDispositionPresent('availableResult')` emite `SignalType.AVAILABLE` y `@onDispositionChanged('availableResult')` emite `CommunicationSignalType.SET` (`assistant.available`).
    - `handleLlmProgress`: actualiza la disposición (`progressResult`, condicionalmente `status: 'downloaded'`) con 0 pulsos directos; `@onDispositionPresent('progressResult')` emite `SignalType.PROGRESS` y `@onDispositionChanged('progressResult')` emite `CommunicationSignalType.SET` (`assistant.progress`).
    - `handleNavigationNavigated`: muta únicamente la disposición (`status: 'navigating'`, `navigationUrl`) con 0 pulsos directos, delegando en `@onDispositionEqual('status', 'navigating')` la emisión de `SignalType.NAVIGATING`.
    - `handleNavigationLoaded`: muta la disposición (`status: 'ready'`, `navigationUrl`, `navigatedResult`) con 0 pulsos directos, delegando en `@onDispositionPresent('navigatedResult')` la emisión de `SignalType.NAVIGATED`.
    - `onStatusReady`: desacoplado en métodos independientes de 1 pulso (`onStatusReady` para `SignalType.READY` y `onStatusReadySync` para `CommunicationSignalType.SET`).
    - `handlePrepare`: actualiza la disposición (`status: 'preparing'`, `systemInstruction`, `initialPrompts`, `sessionRequested: true`) con 0 pulsos directos, delegando en `@onDispositionEqual('sessionRequested', true)` la emisión atómica de `llm.create-session` con las directivas cognitivas completas e `initialPrompts`. Al recibir `llm.session-created`, transiciona a `status: 'ready'`, emitiendo `assistant.ready` tras confirmar la sesión creada y calentada.
- **`./engine/offscreen` (`OffscreenAssistantUca`)**:
  - Corre en el documento Offscreen con acceso completo al DOM Window (Prompt API nativo o WASM).
  - Inerva `OffscreenLlmUca`, `Communication`, `OffscreenHearingUca` y `OffscreenVoiceUca`.
  - **Encapsulación Autónoma de Voz en Assistant**: `OffscreenAssistantUca` es el único responsable de configurar y preparar sus propios motores de voz (`OffscreenVoiceUca`). Al iniciar la configuración (`@onDispositionEqual('status', 'waiting')`) o preparación (`@onDispositionEqual('status', 'preparing')`), emite de forma reactiva e independiente `VoiceSignalType.SETUP` (`voice.setup`) con `{ lang }`, precargando la voz Piper ONNX en paralelo durante la descarga y adquisición de sesión LLM para erradicar cualquier retraso de arranque en frío (3s). Desacopla completamente la página de Setup de cualquier lógica o driver de voz y permite que diferentes variantes de asistente gestionen su propia configuración acústica.
  - Mapea de forma unificada `communication.changed` delegando a handlers independientes decorados con `@onStorageChanged(SignalType.<EVENT>)` (`check-suitability`, `configure`, `download`, `prepare`, `listen`, `think`), los cuales filtran en O(1) y desenvuelven automáticamente su payload tipado en `signal.value` garantizando compatibilidad con el despachador de puerto único de `uca-core`.
  - Al recibir `assistant.think`, ejecuta `handleThink` iniciando un puente secuencial de doble turno en la misma sesión (Single-Session Dual-Turn Bridging):
    1. Conecta un `TransformStream` bridge hacia `voice.stream`, `assistant.stream` (`Communication`) y `hearing.feed-stream`.
    2. Dispara el Turno 1 (Lead-In rápido no-stream de 4 a 10 palabras con oración gramaticalmente completa y cierre obligatorio, completamente dinámico y libre de plantillas fijas) mediante `llm.infer`: si la situación requiere presentarse o saludar, Nhiko emite su saludo y presentación inicial directamente en este primer turno oral; si es el paso de micrófono, propone configurarlo sin anticipar que ya está listo; si es confirmación, emite su confirmación inmediata sin dejar verbos ni coletillas abiertas.
    3. Al recibir `llm.response` (`handleOffscreenLlmResponse`), extrae el texto oral limpio y purga cualquier verbo o coletilla colgada (`sanitizeLeadIn`), lo inyecta en el writer del bridge (iniciando locución física en ~200-300ms TTFA) y dispara de inmediato el Turno 2 mediante `llm.stream` con la directiva de continuación (`Acabas de decir: "${leadIn}"... oraciones completas sin repetir`) y el esquema estructurado JSON (`ASSISTANT_RESPONSE_JSON_SCHEMA`).
    4. Al recibir `llm.streamed` (`handleOffscreenLlmStreamed`), encadena los chunks de habla de Turno 2 hacia el mismo writer del bridge aplicando `createAntiGreetingTransformStream` como salvaguarda léxica para garantizar que Turno 2 no repita saludos y cerrándolo al finalizar, logrando locución fluida gapless con perfecta coherencia conversacional y cronológica.
  - **Vía Rápida (Fast Path) y Reactividad en UCA-Core**: Cuando Brain emite `brain.streamed` sin bridge previo activo, `handleBrainStreamed` encadena directamente a Voice, Chat y Hearing bifurcando `rawSpeech.tee()`. Para evitar que `isDispositionChanged` de `@christian-marino-alvarez/uca-core` descarte la mutación (dado que `normalizeKeys` filtra instancias no-`Object` como `ReadableStream`), actualiza la disposición incluyendo `fastPathSessionId: Date.now()`, forzando la evaluación positiva de cambio para que `@onDispositionPresent('fastPathVoiceStream')`, `@onDispositionPresent('fastPathChatStream')` y `@onDispositionPresent('fastPathHearingStream')` despachen sus señales de forma inmediata hacia Piper, Communication y Hearing (1 Handler = 1 Pulso), limpiando el estado al finalizar la locución en `handleVoiceSpoken`.
  - Al recibir `assistant.listen`, emite `hearing.start` hacia `OffscreenHearingUca`. Si el asistente se encuentra en estado `speaking` o `thinking`, `handleListen` preserva el estado de locución activo en la disposición, garantizando que `@onDispositionEqual('status', 'listening')` no emita `hearing.feed-spoken` (`isSpeaking: false`) de forma prematura mientras la síntesis de voz física sigue en reproducción.
  - Recibe `hearing.stream` desde `OffscreenHearingUca` (`SileroVad` + `SpeechRecognition`) ya limpio y purgado de eco acústico. `handleHearingStream` inspecciona el flujo en tiempo real mediante `bargeInInspector` (`TransformStream`):
    - Captura chunks con `bargeIn: true` disparados por Silero VAD o SpeechRecognition y ejecuta inmediatamente `interruptAssistantSpeech`.
    - Transmite los chunks al bus UI mediante `CommunicationSignalType.SET` (`assistant.transcript`) para renderizar el subtitulado en vivo en la interfaz.
    - Al recibir el chunk final (`chunk.isFinal === true`), extrae el enunciado completo. Si detecta intención de parada (`isStopIntent`), confirma de inmediato con un mensaje empático (`resolveStopAckMessage`) en `speechText`. De lo contrario, canaliza el enunciado limpio hacia `dispatchUserSpeechToCognitive(finalPrompt)`.
    - `dispatchUserSpeechToCognitive` calcula agnósticamente el peso de inferencia (`calculatePromptWeight`): si es pesado activa Reflex (Sistema 1) para un acuse acústico inmediato (~300 ms) enlazado mediante bridge hacia Brain (Sistema 2 con `adaptPromptForContinuity`), y si es ligero transiciona directamente a Brain mediante la vía rápida (Fast Path). Esto erradica por completo la inyección de hipótesis parciales a Gemini Nano (`append`), previene la saturación del KV cache y elimina los bucles degenerativos del LLM.
  - **Purgado de Contexto al Explorar (`navigation.exploring`)**: Al recibir el evento de sesión `navigation.exploring` (`handleOffscreenExploringChanged`), `OffscreenAssistantUca` pulsa `BrainSignalType.PREPARE` con `force: true`, comandando a `OffscreenBrainUca` y `PromptApi` a recrear la sesión de inferencia deliberativa desde cero (0 tokens residuales), purgando el historial de configuración y garantizando el 100% de la ventana de contexto de Gemini Nano disponible para la navegación.
  - **Sincronización Contextual de Navegación**: `handleOffscreenNavigationSession` recibe `navigation.session` desde Session Storage hidratando de forma reactiva `navigationSession` en la disposición; únicamente transiciona a `status: 'ready'` y establece `navigatedResult` si el asistente se encontraba en curso de navegación activa (`status: 'navigating'` y `session.status === 'ready'`), erradicando emisiones espurias de `assistant.navigated` durante la sincronización ambiental de ventanas y pestañas al arrancar.
  - **Invariante Cero Variables de Clase, Estado en Disposition y Actualización vía `updateDisposition`**: Todo el estado de `AssistantUca` y `OffscreenAssistantUca` reside exclusivamente en `disposition.aim.body` (`status`, `listenLanguage`, `systemInstruction`, `initialPrompts`, `interrupted`, `activeStreamAbortController`, `hasIntroduced`, `spokenTimestamp`, `lastVoiceError`, `lastCall`), inicializado desde `DEFAULT_ASSISTANT_BODY`. Todas las mutaciones de directivas e idioma ocurren estrictamente mediante `this.updateDisposition({ ... })` durante la configuración (`handleConfigure`), preparación (`handlePrepare`) o escucha (`handleListen`). Los handlers operacionales (`handleHearingStream`, `handleThink`, `handleSpeak`) consumen directamente sus payloads o valores de `this.body` sin recurrir a banderas intermedias obsoletas (`isVoiceStreaming`) ni a cálculos locales de fallback (`?? resolve...`), asegurando coherencia reactiva absoluta en toda la arquitectura. El verbo discreto `assistant.speak` (`handleSpeak`) lee su entrada directamente mediante el lector de payload (`this.extractPayload<AssistantSpeakPayload>`) y comanda `voice.speak` hacia `OffscreenVoiceUca` cumpliendo estrictamente 1 Handler = 1 Pulso.
  - **Puente Cross-Context de Acciones hacia Communication**: `@onDispositionChanged('lastCall')` reacciona de forma reactiva a las llamadas a herramientas emitidas por el LLM en Offscreen emitiendo `CommunicationSignalType.SET` (`event: 'assistant.call'`) hacia Session Storage, permitiendo que `Engine` (Service Worker) reciba y ejecute la navegación en `EngineNavigationUca` sin acceso directo de Offscreen a `chrome.tabs`.
  - Cuando un delta trae `bargeIn: true`, `interruptAssistantSpeech` NO emite pulsos directamente en el handler: actualiza la disposición (`interrupted: true`, `status: 'listening'`). El decorador `@onDispositionEqual('interrupted', true)` reacciona de forma idempotente emitiendo un único pulso `voice.stop`, y `@onDispositionEqual('status', 'listening')` notifica `hearing.feed-spoken` (`isSpeaking: false`), evitando desincronización por pulsos asíncronos concurrentes.
  - Al completarse el turno (`processFinalChunk`), ante una intención de parada (`isStopIntent`) actualiza la disposición a `waiting` y emite un único pulso de sincronización de stream hacia Document PiP (`assistant.stream`); en caso contrario actualiza a `thinking` y canaliza el turno hacia `llm.stream`.
  - Al recibir `llm.streamed`, el handler `handleOffscreenLlmStreamed` constituye la segunda excepción justificada del sistema (simétrica a `handleHearingStream`): muta la disposición a `status: 'speaking'` y despacha exactamente **3 pulsos** hacia los dominios receptores utilizando los streams ya demultiplexados por `StreamTransformer` (`payload.speechStream` y `payload.chatStream`, o bifurcados con `payload.stream.tee()` si es texto plano):
    - Pulso 1: `voice.stream` (`VoiceSignalType.STREAM`) compartiendo `voiceStream` directamente con `OffscreenVoiceUca` para síntesis física de voz en su propio dominio.
    - Pulso 2: `assistant.stream` (`CommunicationSignalType.SET`) compartiendo `chatStream` directamente hacia Document PiP / UI vía `Communication`.
    - Pulso 3: `hearing.feed-stream` (`HearingSignalType.FEED_STREAM`) compartiendo `hearingStream` directamente con `OffscreenHearingUca` para activar la puerta Half-Duplex (`silero-vad.set-mode({ ttsActive: true })` encadenando `speech-recognition.suspend`) y alimentar el cancelador léxico de eco (`EchoCancelTransformer`).
    - Cada UCA consumidora gobierna su propio dominio de acción, lectura y transforms sin bucles de sincronización manual.
    - El decorador `@onDispositionEqual('status', 'speaking')` notifica complementariamente `hearing.feed-spoken` (`isSpeaking: true`) cuando la locución es por texto discreto (`handleSpeak`), mientras que la señal hacia páginas `assistant.speaking` (`CommunicationSignalType.SET`) se despacha reactivamente desde `handleVoiceSpeaking` en el instante milimétrico en que el audio físico comienza a sonar en el DAC (`voice.speaking` <- `piper.speaking`), erradicando cualquier desfase entre el cambio visual de la UI y el sonido real.
    - Al completarse la locución (`voice.spoken`), `handleVoiceSpoken` actualiza la disposición (`status: 'listening'`, `hasIntroduced: true`, `spokenTimestamp`) con cero pulsos directos; `@onDispositionChanged('spokenTimestamp')` emite estrictamente 1 pulso `assistant.spoken` hacia el bus interno y `@onDispositionChanged('spokenTimestamp')` emite `CommunicationSignalType.SET` (`event: 'assistant.spoken'`) hacia Session Storage para activar el botón 'Continuar' en Pages (`PageAppUca`), mientras `@onDispositionEqual('status', 'listening')` emite `hearing.feed-spoken` (`isSpeaking: false`), reanudando `speech-recognition.resume` tras el periodo de reverberación de la sala y garantizando la eliminación completa del bucle de auto-escucha y eco acústico. Con `createAntiContagionTransformStream()`, se purgan muletillas afirmativas de inicio ("Excelente,", "Genial,") o introducciones residuales de escucha ("Ya te escucho") en la continuación de Brain hacia el bridge sin amputar verbos rectores de acción.
    - **Propagación Dinámica de Presentación y Filtro Anti-Greeting**: Al despachar `llm.stream` en `handleHearingStream`, `resolveContextualSystemInstruction()` inyecta dinámicamente la directiva de estado `[ESTADO CONVERSACIONAL CRÍTICO]` (extraída de `conversationalStateSchema` vía `.describe()`) prohibiendo terminantemente volver a decir "Hola, soy Niko" o presentarte si `hasIntroduced: true`. Complementariamente, `handleOffscreenLlmStreamed` canaliza `speechStream` y `chatStream` a través de `createAntiGreetingTransformStream()`, podando cualquier prefijo repetitivo remanente (`/^Hola,?\s+soy Niko/i`) para erradicar el contagio de saludos en SLMs locales.
- **`./pages` (`PagesAssistantUca`)**:
  - Corre en páginas de la extensión (ej. Setup o futuro PiP).
  - Inerva `Communication` y actúa como puente desacoplado hacia `OffscreenAssistantUca`.
  - Mapea de forma unificada `communication.changed` multiplexando eventos de Session Storage (`assistant.suitability`, `assistant.progress`, `assistant.available`, `assistant.ready`, `assistant.stream`, `assistant.transcript`, `assistant.speaking`, `assistant.response`, `assistant.spoken`) soportando tanto `payload.event` como `payload.key` para deltas de streaming. Emite `assistant.speaking` y `assistant.spoken` al cambiar el estado de locución en Offscreen, y `assistant.transcript` con chunks o stream del habla del usuario hacia Pages / Document PiP.
