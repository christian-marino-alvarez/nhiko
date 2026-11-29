# Nhiko — Architecture & Contracts Master Summary (`SUMMARIES.md`)

This master catalog documents all Capabilities and UCAs present in the `@nhiko` workspace under `@christian-marino-alvarez/uca-core@0.1.4`.

---

## 0. Development & Architecture Rules

- **`CODE_IN_ENGLISH` (Strict English Source Code)**: ALL source code, identifiers, Zod schemas, canonical enum keys/values, signal names, types, function/method names, constants names, and internal technical contracts MUST be written strictly in **English**. Canonical requirement enums are:
  - `operation`: `'buy' | 'rent' | 'new_build' | 'investment'`
  - `buildingType`: `'new_build' | 'resale' | 'indifferent'`
  - `constructionPhase`: `'off_plan' | 'under_construction' | 'key_ready'`
  - `condition`: `'renovated' | 'good' | 'needs_renovation'`
- **`SESSION_LANGUAGE_VALUES` (User-Facing Values Localized to Session Language)**: All user-facing display labels, UI status text, summaries (`requirementsSummary`), PiP requirement badges, system/assistant instructions, and conversational free-text values (`propertyTypes`, `zones`, `mustHave`, `dealBreakers`, `lifestyleNotes`, `orientation`) MUST be rendered/produced in the **active session language** (`'es'` by default, or the active session `language` propagated from `AppUca` → `ExploreUca` → `DocumentPip` / `AssistantUca` / `UserDataUca`). Canonical English enums are translated to the active session language at presentation/formatting layers via pure lookup maps in `constants.mts` (`CONSTANTS_NO_LOGIC`).
- **Core UCA Structural Invariants**: `constants.mts` has 0 functions (`CONSTANTS_NO_LOGIC`), 0 mutable class fields (state lives exclusively in `disposition.aim.body`), `Single Return` per method, `1 Handler = 1 Pulso` (`NO_MIX_UPDATE_AND_PULSE`), and zero raw `Promise` / `await` inside UCAs (reactive UCA orchestration via `updateDisposition` + `@onDisposition*` decorators or Web Streams `TransformStream`/`WritableStream` pipelines; async browser/runtime `await`s belong strictly in primitive leaf Capabilities).

### Prompting Architecture Rules
- **`PROMPT_KEY_VALUE_REFERENCES` (Key:Value + Single Definition & References Only)**: Every prompt and Zod-derived `RESPONSE_SCHEMA` MUST follow a strict `key:value` + reference architecture:
  - **Single Definition**: Define each schema, list, or enum **once** under its canonical key; every other key MUST reference it strictly by key or enum name without repeating its values.
  - **Zero Inline Examples**: Never include inline examples (`e.g.`, sample values, hardcoded option lists, or literal templates) inside prompt contracts or schema descriptions; use abstract deterministic definitions and schema references only.
  - **External `ENUMS` Dictionary + Zod Enum Type References**: Shared Zod prompt formatters live in `@nhiko/uca-llm/schema` (`formatEnumsForPrompt`, `formatDescribedEnumsForPrompt`, `formatJsonSchemaTemplateForPrompt`, `formatZodSchemaDescriptionsForPrompt`, `toolDescriptorSchema`). Finite lists passed as `ENUMS` render by enum type name rather than expanding values inline, while preserving real JSON Schema `enum` arrays for GBNF `responseConstraint`.
  - **Single-State Assistant Contract (2-LLM Architecture)**: `OffscreenAssistantUca` operates as local **Sistema 1** in a single conversational state (`active`), emitting `{ speech }` during Setup (`!isExploring`) and `{ reasoning, speech }` during Explore with compact `<context>` (`hasNavigated`, `requirementsSaved`, `activePageTitle`), while unified cloud **Sistema 2** (`OffscreenBrainUca`) owns all tool planning, page analysis, and deep reasoning over deterministic 0-LLM executors (`OffscreenDispatcherUca` and `OffscreenNavigationUca`).

## 1. Capabilities Catalog (`packages/capabilities/*`)

### [Browser](file:///Users/milos/Documents/workspace/nhiko/packages/capabilities/browser/SUMMARY.md) (`@nhiko/capability-browser`)
- **ID**: `browser`
- **Scopes**: Engine / Offscreen / Pages / Shard (`./engine`, `./pages`, `./shard`, `./constants`, `./schema`, `./types`)
- **AIM**: Detectar el entorno de la página, conectividad y user agent con soporte autónomo de Offscreen para Engine (Service Worker)
- **Inputs**: `browser.detect` (`handleDetect`)
- **Outputs**:
  - `browser.detected`: Snapshot del navegador con `online`, `userAgent` estructurado, `navigator`, `window`, `viewport`, `location`.
  - `browser.online`: Notificación de conexión a Internet restablecida (en Engine, autogestionada vía Offscreen bridge).
  - `browser.offline`: Notificación de pérdida de conexión a Internet (en Engine, autogestionada vía Offscreen bridge).

### [Communication](file:///Users/milos/Documents/workspace/nhiko/packages/capabilities/communication/SUMMARY.md) (`@nhiko/capability-communication`)
- **ID**: `communication`
- **Scopes**: Engine / Offscreen / Pages / Shard (`./engine`, `./pages`, `./shard`, `./types`, `./schema`, `./decorators`)
- **AIM**: Reactively coordinate and synchronize state across extension execution contexts via Chrome Session Storage bridge, with `setAccessLevel({ accessLevel: 'TRUSTED_AND_UNTRUSTED_CONTEXTS' })` enabled to seamlessly bridge Service Worker and Content Scripts (shards)
- **Inputs**: `communication.set` (`handleSet`, con soporte para `value?: unknown` o `stream?: ReadableStream` drenado y persistido con throttling adaptativo `250ms` / `48` chars hacia session storage), `communication.get` (`handleGet`)
- **Outputs**: `communication.set-completed`, `communication.changed` (emite deltas `{ chunk, accumulated, done }` durante streaming y envelopes estándar `{ event, key, value, writerId, timestamp }`)
- **Decorators**: `@onStorageChanged(targetEvent)` filtrando y desenvolviendo el valor directo en `signal.value`

### [Runtime](file:///Users/milos/Documents/workspace/nhiko/packages/capabilities/runtime/SUMMARY.md) (`@nhiko/capability-runtime`)
- **ID**: `runtime`
- **Scopes**: Engine / Offscreen / Pages / Shard (`./engine`, `./pages`, `./shard`, `./constants`, `./types`, `./schema`)
- **AIM**: Monitor and dispatch extension lifecycle events, action clicks, page navigation with tab reuse/focus, and manage offscreen document
- **Inputs**: `runtime.open-page` (`handleOpenPage`), `runtime.ensure-offscreen` (`handleEnsureOffscreen`)
- **Outputs**: `runtime.icon.clicked`, `runtime.installed`, `runtime.updated`, `runtime.page-opened`, `runtime.offscreen-ready`, `runtime.error`

### [Css](file:///Users/milos/Documents/workspace/nhiko/packages/capabilities/css/SUMMARY.md) (`@nhiko/capability-css`)
- **ID**: `css`
- **Scopes**: Pages (`./pages`, `./constants`, `./types`, `./schema`)
- **AIM**: Compilar y aplicar reglas y tokens CSS Material Design 3 reactivos al DOM
- **Inputs**: `style.mount`, `style.resolve`, `style.apply`, `style.remove`
- **Outputs**: `style.mounted`, `style.resolved`, `style.applied`, `style.removed`, `style.error`
- **M3 Styling**: Estilo Material Design 3 de botones con distinción visual estricta: `button[id]:not(:disabled)` activo (`#14213D`, sombra, hover) frente a `button[id]:disabled` (`rgba(20, 33, 61, 0.12)`, texto atenuado `0.38`, sin sombra, `cursor: not-allowed`, `pointer-events: none`). Paridad visual estricta para tarjetas y logotipos (`#onboarding-card, #setup-card, #explore-card` y `#onboarding-logo, #setup-logo, #explore-logo` con dimensiones canónicas 56x56px proporcionales, contain, drop-shadow y centrado horizontal).

### [Material](file:///Users/milos/Documents/workspace/nhiko/packages/capabilities/material/SUMMARY.md) (`@nhiko/capability-material`)
- **ID**: `material`
- **Scopes**: Pages (`./pages`, `./constants`, `./types`, `./schema`)
- **AIM**: Resolver el sistema de diseño espacial y tokens Material Design 3 para componentes visuales
- **Inputs**: `material.query`, `material.resolve`
- **Outputs**: `material.provided`, `material.resolved` (con metadatos `component` y `elementId`), `material.error`

### [WebComponent](file:///Users/milos/Documents/workspace/nhiko/packages/capabilities/web-component/SUMMARY.md) (`@nhiko/capability-web-component`)
- **ID**: `web-component`
- **Scopes**: Pages (`./pages`, `./constants`, `./types`, `./schema`)
- **AIM**: Renderizar o actualizar idempotentemente elementos en el Light DOM y capturar eventos de usuario
- **Inputs**: `component.render`, `component.update`, `component.remove`
- **Outputs**: `component.rendered`, `component.updated`, `component.removed`, `component.event`, `component.error`

### [Stepper](file:///Users/milos/Documents/workspace/nhiko/packages/capabilities/stepper/SUMMARY.md) (`@nhiko/capability-stepper`)
- **ID**: `stepper`
- **Scopes**: Pages (`./pages`, `./constants`, `./types`, `./schema`)
- **AIM**: Renderizar y actualizar un indicador de pasos (Stepper / Steps Bar) conforme a Material Design 3 en el DOM
- **Inputs**: `stepper.render`, `stepper.update`, `stepper.remove`
- **Outputs**: `stepper.rendered`, `stepper.updated`, `stepper.removed`

### [DeviceSelector](file:///Users/milos/Documents/workspace/nhiko/packages/capabilities/device-selector/SUMMARY.md) (`@nhiko/capability-device-selector`)
- **ID**: `device-selector`
- **Scopes**: Pages (`./pages`, `./constants`, `./types`, `./schema`)
- **AIM**: Renderizar y gestionar un selector de dispositivos de entrada de audio (micrófonos) conforme a Material Design 3 con iconos y cambio dinámico
- **Inputs**: `device-selector.render`, `device-selector.update`, `device-selector.remove`
- **Outputs**: `device-selector.rendered`, `device-selector.updated`, `device-selector.removed`, `device-selector.change`

### [Telemetry](file:///Users/milos/Documents/workspace/nhiko/packages/capabilities/telemetry/SUMMARY.md) (`@nhiko/capability-telemetry`)
- **ID**: `telemetry`
- **Scopes**: Engine / Pages / Shard (`./engine`, `./pages`, `./shard`, `./constants`, `./types`, `./schema`)
- **AIM**: Interceptar, trazar y registrar en consola con badges y estilos CSS todas las señales y actividad de cada UCA y Capability en el bus reactivo
- **Inputs**: `telemetry.observe` (`handleObserve`)
- **Outputs**: `telemetry.lifecycle`, `telemetry.activity`

### [SpeechRecognition](file:///Users/milos/Documents/workspace/nhiko/packages/capabilities/speech-recognition/SUMMARY.md) (`@nhiko/capability-speech-recognition`)
- **ID**: `speech-recognition` (Pages) / `offscreen-speech-recognition` (Offscreen)
- **Scopes**: Pages / Engine Offscreen (`./pages`, `./engine/offscreen`, `./offscreen`, `./constants`, `./types`, `./schema`)
- **AIM**: Encapsular exclusivamente la API nativa del navegador `SpeechRecognition` / `webkitSpeechRecognition`, emitiendo un `ReadableStream<SpeechRecognitionSegmentEvent>` canónico (algoritmo de Google) con rearmado continuo automático, watchdog de `onaudiostart` (`2500 ms`), soporte `skipMicProbe` cuando `SileroVad` retiene el micrófono y soporte de `suspend` / `resume` (incluyendo reciclaje forzado `{ force: true }`) sin cerrar el stream
- **Inputs**: `speech-recognition.start` (`handleStart`), `speech-recognition.stop` (`handleStop`), `speech-recognition.abort` (`handleAbort`), `speech-recognition.suspend` (`handleSuspend`), `speech-recognition.resume` (`handleResume`)
- **Outputs**: `speech-recognition.stream`, `speech-recognition.chunk`, `speech-recognition.started`, `speech-recognition.stopped`, `speech-recognition.suspended`, `speech-recognition.resumed`, `speech-recognition.error`

### [SileroVad](file:///Users/milos/Documents/workspace/nhiko/packages/capabilities/silero-vad/SUMMARY.md) (`@nhiko/capability-silero-vad`)
- **ID**: `silero-vad` (Pages) / `offscreen-silero-vad` (Offscreen)
- **Scopes**: Pages / Engine Offscreen (`./pages`, `./engine/offscreen`, `./offscreen`, `./constants`, `./types`, `./schema`)
- **AIM**: Detectar actividad de voz humana y barge-in acústico en tiempo real a 16 kHz mediante Silero VAD v5 ONNX WASM local (`silero_vad.onnx`, 2.2 MB, cero red) sobre `getUserMedia` con WebRTC AEC3 y remuestreo antialiasing en `AudioWorklet`
- **Inputs**: `silero-vad.check-suitability`, `silero-vad.prepare`, `silero-vad.start`, `silero-vad.stop`, `silero-vad.set-mode`
- **Outputs**: `silero-vad.suitability`, `silero-vad.ready`, `silero-vad.started`, `silero-vad.stopped`, `silero-vad.mode-changed`, `silero-vad.speech-start`, `silero-vad.speech-end`, `silero-vad.barge-in`, `silero-vad.error`

### [Media](file:///Users/milos/Documents/workspace/nhiko/packages/capabilities/media/SUMMARY.md) (`@nhiko/capability-media`)
- **ID**: `media` (Pages) / `offscreen-media` (Offscreen)
- **Scopes**: Pages / Offscreen (`./pages`, `./engine/offscreen`, `./offscreen`, `./constants`, `./types`, `./schema`)
- **AIM**: Gestionar el hardware multimedia del navegador (permisos de audio/video, enumeración de dispositivos y selección de dispositivo preferido)
- **Inputs**: `media.query` (`handleQuery`), `media.request` (`handleRequest`), `media.list-devices` (`handleListDevices`), `media.select-device` (`handleSelectDevice`)
- **Outputs**: `media.status` (estado de permisos y dispositivos disponibles), `media.devices`, `media.selected`, `media.device-changed`, `media.error`
- **Invariants**: 1 Handler = 1 Pulso estricto (eliminando dobles emisiones por `updateDisposition` redundante) y regla de salida única (Single Return) sin bifurcaciones con retornos tempranos.

### [DocumentPip](file:///Users/milos/Documents/workspace/nhiko/packages/capabilities/document-pip/SUMMARY.md) (`@nhiko/capability-document-pip`)
- **ID**: `document-pip`
- **Scopes**: Pages (`./pages`, `./constants`, `./types`, `./schema`)
- **AIM**: Encapsular la API de Document Picture-in-Picture (`documentPictureInPicture.requestWindow`) para abrir, actualizar y cerrar ventanas flotantes en el contexto de páginas de extensión, gestionando el ciclo de vida, estilos, favicon y renderizado de la ventana PiP con el isotipo oficial de Nhiko (bicolor navy/gold sobre squircle alabastro), botón localizado de acceso al Chrome Side Panel nativo (`#open-side-panel-btn` / `★ Pisos` con contador sincronizado en vivo vía `chrome.storage.local`), barra de requisitos localizada por `language` (`PIP_REQUIREMENTS_LABELS_BY_LANGUAGE` mapeando enums canónicos en inglés al idioma de sesión), diálogo del asistente con sincronización en tiempo real y auto-scroll de las locuciones reproducidas por Piper VITS (`#assistant-message-bubble`), estado de audio interactivo (`#status-text`), y streaming reactivo de transcripción mediante pipeline Web Streams (`TransformStream` + `WritableStream`) con ventana deslizante dinámica de 2 líneas
- **Inputs**: `document-pip.open` (`handleOpen`), `document-pip.update` (`handleUpdate`), `document-pip.close` (`handleClose`)
- **Outputs**: `document-pip.opened`, `document-pip.updated`, `document-pip.closed`, `document-pip.error`

### [Piper](file:///Users/milos/Documents/workspace/nhiko/packages/capabilities/piper/SUMMARY.md) (`@nhiko/capability-piper`)
- **ID**: `piper`
- **Scopes**: Engine Offscreen (`./engine/offscreen`, `./constants`, `./types`, `./schema`, `./phrase-stream`, `./pcm-postprocess`)
- **AIM**: Sintetizar voz neural en tiempo real a 22.05 kHz mediante Piper VITS ONNX acelerado con WASM SIMD ejecutado fuera del hilo principal en un Web Worker dedicado (`app/offscreen/workers/piper-vits.worker.js`, con transferencia zero-copy `Transferable` del `ArrayBuffer` PCM, carga paralela con `piper_phonemize` y cancelación por generación ante barge-in) con arquitectura multi-idioma escalable (resolución dinámica de tokens de puntuación `resolveModelPunctuation` desde `config.phoneme_id_map`, adaptadores léxicos por locale `LocaleTextAdapter` para `es`, `en`, `fr`, `de` con apócope numérica española ante `mil`/`millón`, restauración de signos `¿` omitidos vía `restoreSpanishOpeningQuestionMarks`, restauración de tildes esdrújulas frecuentes y limpieza de muletillas protegida por lookahead negativo Unicode `(?!\p{L})`, y hook modular `postProcessPhonemeIds`), escalas VITS alineadas con `nhiko-medium.onnx.json` (`0.52 / 1.03 / 0.62`; preguntas `0.50 / 0.99 / 0.68`; cifras/precios `0.50 / 1.07 / 0.58`; cortas `0.44 / 1.28 / 0.48`) + pausas respiratorias diferenciadas en `AudioContext` (`95 ms` cláusula / `210 ms` oración / `250 ms` antes de pregunta, `0 ms` en primer segmento) + préstamos inmobiliarios para `espeak-ng` (`Homes`→`Joms`, `AEDAS`→`Aedas`, `parking`→`parquin`, `online`→`onlain`) + *pre-roll* mínimo de `45 ms`, segmentación prosódica de baja latencia para primera frase (`FIRST_PHRASE_CLAUSE_MIN_CHARS = 28`, `FIRST_PHRASE_MAX_CHARS = 92`, `MIN_PHRASE_LENGTH_CHARS = 110`, `MAX_PHRASE_LENGTH_CHARS = 175`, `MIN_FIRST_PHRASE_TAIL_CHARS = 18`) respetando puntuación terminal `TERMINAL_SENTENCE_END` dentro de `maxSentenceCut` (`128`/`175`), protección recursiva de cadenas átonas (posesivos/demostrativos/preposiciones/números) y preguntas abiertas `¿...?` más sellado terminal `.` en `flush()`, blindaje fonético castellano `applyAllophoneMap: true` + lista blanca de 38 IDs entrenados + sinalefa homosilábica segura (protegiendo conjunciones monosílabas como `"o"`, `"a"`, `"e"`) preservando estrictamente la alternancia nativa `[fonema, 0]` de VITS sin geminación artificial fuera de distribución, reciclaje del heap WASM cada 45 llamadas, cadena DSP barítono con compresión de picos (`highpass 62 Hz` / `warmBody 132 Hz +1.2 dB` / `deBox 355 Hz -1.2 dB` / `deScanner 1160 Hz -2.0 dB` / `deHarsh 3.35 kHz -0.5 dB` / `lowpass 7900 Hz` / `DynamicsCompressorNode` `-14 dB`, ratio `3:1`) más fade-in 6 ms y release 32 ms sin recorte de sílabas finales, finalización exacta por `onended` del último `AudioBufferSourceNode` sin polling, prefetch concurrente y *gapless scheduling* con telemetría y cero llamadas de red externas
- **Inputs**: `piper.check-suitability`, `piper.preload`, `piper.create-session`, `piper.warm`, `piper.prepare`, `piper.voices`, `piper.languages`, `piper.stream`, `piper.stop`, `piper.pause`, `piper.resume`
- **Outputs**: `piper.suitability`, `piper.preloaded`, `piper.session-created`, `piper.warmed`, `piper.ready`, `piper.voices.result`, `piper.languages.result`, `piper.speaking`, `piper.spoken`, `piper.stopped`, `piper.paused`, `piper.resumed`, `piper.error`

### [WebSpeech](file:///Users/milos/Documents/workspace/nhiko/packages/capabilities/web-speech/SUMMARY.md) (`@nhiko/capability-web-speech`)
- **ID**: `web-speech` (Pages) / `offscreen-web-speech` (Offscreen)
- **Scopes**: Pages / Engine Offscreen (`./pages`, `./engine/offscreen`, `./offscreen`, `./constants`, `./types`, `./schema`)
- **AIM**: Sintetizar voz hablada nativa mediante Web Speech API procesando streams de texto en tiempo real (`ReadableStream<string>`) mediante una canalización Web Streams con `TransformStream` y `WritableStream` directamente en la API de Offscreen (`engine/offscreen.mts`) sin helpers externos, extrayendo chunks reproducibles, sanitizando emojis, formato Markdown y notas entre paréntesis mediante `sanitizeForSpeech` y seleccionando voces de alta calidad o restringidas a voces locales del sistema (`localOnly: true`) para garantizar cero tráfico hacia servidores remotos
- **Inputs**: `web-speech.setup` (`handleSetup`), `web-speech.stream` (`handleStream`), `web-speech.speak` (`handleSpeak`), `web-speech.stop` (`handleStop`), `web-speech.pause` (`handlePause`), `web-speech.resume` (`handleResume`), `web-speech.voices` (`handleVoices`), `web-speech.check-suitability` (`handleCheckSuitability`)
- **Outputs**: `web-speech.setup-completed`, `web-speech.suitability`, `web-speech.voices.result`, `web-speech.spoken`, `web-speech.stopped`, `web-speech.paused`, `web-speech.resumed`, `web-speech.started`, `web-speech.error`

### [Tabs](file:///Users/milos/Documents/workspace/nhiko/packages/capabilities/tabs/SUMMARY.md) (`@nhiko/capability-tabs`)
- **ID**: `tabs` / `engine-tabs` (Engine) / `offscreen-tabs` (Offscreen) / `pages-tabs` (Pages) / `shard-tabs` (Shard)
- **Scopes**: Engine / Offscreen / Pages / Shard (`./engine`, `./engine/offscreen`, `./pages`, `./shard`, `./constants`, `./types`, `./schema`)
- **AIM**: Facade reactivo de la API chrome.tabs para gestión y observación de pestañas del navegador en extensiones
- **Inputs**: `tabs.create` (`handleCreate`), `tabs.get` (`handleGet`), `tabs.get-current` (`handleGetCurrent`), `tabs.query` (`handleQuery`), `tabs.update` (`handleUpdate`), `tabs.remove` (`handleRemove`), `tabs.reload` (`handleReload`), `tabs.duplicate` (`handleDuplicate`), `tabs.highlight` (`handleHighlight`), `tabs.move` (`handleMove`), `tabs.go-back` (`handleGoBack`), `tabs.go-forward` (`handleGoForward`), `tabs.discard` (`handleDiscard`), `tabs.group` (`handleGroup`), `tabs.ungroup` (`handleUngroup`), `tabs.capture-visible` (`handleCaptureVisible`)
- **Outputs**: `tabs.created`, `tabs.got`, `tabs.current`, `tabs.queried`, `tabs.updated`, `tabs.removed`, `tabs.reloaded`, `tabs.duplicated`, `tabs.highlighted`, `tabs.moved`, `tabs.went-back`, `tabs.went-forward`, `tabs.discarded`, `tabs.grouped`, `tabs.ungrouped`, `tabs.captured-visible`, `tabs.error`, y eventos nativos de `chrome.tabs` (`tabs.on-created`, `tabs.on-updated`, `tabs.on-moved`, `tabs.on-activated`, `tabs.on-highlighted`, `tabs.on-detached`, `tabs.on-attached`, `tabs.on-removed`, `tabs.on-replaced`)

### [Windows](file:///Users/milos/Documents/workspace/nhiko/packages/capabilities/windows/SUMMARY.md) (`@nhiko/capability-windows`)
- **ID**: `windows` / `engine-windows` (Engine) / `offscreen-windows` (Offscreen) / `pages-windows` (Pages) / `shard-windows` (Shard)
- **Scopes**: Engine / Offscreen / Pages / Shard (`./engine`, `./engine/offscreen`, `./pages`, `./shard`, `./constants`, `./types`, `./schema`)
- **AIM**: Facade reactivo de la API `chrome.windows` para consulta, gestión y observación de ventanas del navegador en extensiones
- **Inputs**: `windows.get`, `windows.get-current`, `windows.get-all`, `windows.create`, `windows.update`, `windows.remove`
- **Outputs**: `windows.got`, `windows.current`, `windows.all`, `windows.created`, `windows.updated`, `windows.removed`, `windows.error`, `windows.on-created`, `windows.on-removed`, `windows.on-focus-changed`

### [Dom](file:///Users/milos/Documents/workspace/nhiko/packages/capabilities/dom/SUMMARY.md) (`@nhiko/capability-dom`)
- **ID**: `dom` / `engine-dom` (Engine) / `offscreen-dom` (Offscreen) / `pages-dom` (Pages) / `shard-dom` (Shard)
- **Scopes**: Engine / Offscreen / Pages / Shard (`./engine`, `./engine/offscreen`, `./pages`, `./shard`, `./constants`, `./types`, `./schema`)
- **AIM**: Proporcionar la capacidad de interactuar directamente con los elementos y contenido del DOM de la página web activa (clic, rellenar inputs, seleccionar opciones, filtrar e inspeccionar) tanto mediante scripts inyectados desde Engine como directamente desde el Content Script (ShardDom) con MutationObserver e indexación reactiva
- **Tool Ownership**: OWNER único de las herramientas de interacción en página (`DEFAULT_DOM_TOOLS`: `click_element`, `fill_input`, `select_option`, `filter_page`, `inspect_page`), cada una con descriptor estándar WebMCP `{ name, description, inputSchema, annotations }` (`additionalProperties: false` en `inputSchema`) y ejecución de `assistant.call` con `{ name, args }` (preservando `tabId`, filtrando estrictamente pestañas `http(s)://` frente a `chrome-extension://` y pasando `args` JSON-serializables sin `undefined` a `chrome.scripting.executeScript`) bajo Single Return y 1 Handler = 1 Pulso.
- **Inputs**: `dom.click` (`handleClick`), `dom.fill` (`handleFill`), `dom.select` (`handleSelect`), `dom.filter` (`handleFilter`), `dom.inspect` (`handleInspect`), `dom.scroll` (`handleScroll`), `communication.changed` (interpreta `assistant.call` desde Session Storage estrictamente bajo demanda sin auto-inspección en `navigation.session` ni `MutationObserver`)
- **Outputs**: `dom.clicked`, `dom.filled`, `dom.selected`, `dom.filtered`, `dom.inspected`, `dom.scrolled`, `dom.actions` (`PageActionCatalog` con `links: { text: string }[]` y `menu: { text: string }[]` libres de `href` y de `<cite>`/URLs incrustadas, objetos estructurados en `clickable: { text?, selector?, role? }[]`, `fillable: { label?, placeholder?, selector? }[]` y `filters: { label?, type?, options? }[]` HTML5 acotados y agrupados por `<fieldset>`/`legend` —omitidos en SERP `search-results`—, soportando `filter_page` con `minBathrooms` y `features` sobre checkboxes/radios/labels/enlaces de filtrado; más `specs?: string[]`, priorización espacial por viewport tras scroll y clics tolerantes a encabezados/diacríticos/tabs/acordeones; emitido bajo demanda o tras `650 ms` en acciones DOM en misma URL), `dom.changed` (`{ url, title, tabId, timestamp, forms, links, images, context, source }` con `links` sin `href` y `context` enriquecido con `specs`), `dom.error`, `communication.set`

### [InteractionPage](file:///Users/milos/Documents/workspace/nhiko/packages/capabilities/interaction-page/SUMMARY.md) (`@nhiko/capability-interaction-page`)
- **ID**: `interaction.page` (Base) / `engine-interaction-page` (Engine) / `offscreen-interaction-page` (Offscreen) / `pages-interaction-page` (Pages) / `shard-interaction-page` (Shard)
- **Scopes**: Engine / Offscreen / Pages / Shard (`./engine`, `./engine/offscreen`, `./pages`, `./shard`, `./constants`, `./types`, `./schema`)
- **AIM**: Ejecutar acciones interactivas y consultas DOM estructuradas en la página web activa (`http(s)://`) para `OffscreenDispatcherUca` (bajo `OffscreenBrainUca`) vía `chrome.scripting.executeScript` (Engine) o DOM directo (Shard), leyendo atributos de formulario vía `getAttribute('id'|'name')` (evitando *DOM clobbering* de `HTMLFormElement` con `<input name="name">`), etiquetando inputs (`I1..`), botones y *expanders* clickables visibles (`B1..`, priorizando botones visibles de cierre/descarte dentro de `[role="dialog"]`/`[aria-modal="true"]`/modales —incluyendo botones icono-only `.modal-close` como `"Cerrar modal"`—, seguidos de `<main>`/`<article>`, controles de expansión como `"Leer más"` y filtros por delante de `header`/`nav`/`footer` y botones ocultos) y enlaces de contenido (`L1..`, priorizando `<main>`/`<article>`/tarjetas de promoción y detalle por delante de `<aside>`/filtros/sidebars/footers antes de asignar `L1..`), filtrando enlaces de utilidad/chrome de Google (`accounts.google.com`, `support.google.com`) y barras `header`/`nav` tanto en `extractPageMapScript` como en `pageListLinksScript` y `pageClickScript` (verificando `targetText`, extrayendo texto de `:has-text(...)`, haciendo fallback si `role` no encuentra coincidencias, resolviendo CTAs de tarjeta `"Heading — Action"` y *expanders* clickables en `span`/`div`/`label`), y calculando `scrollY` esperado en `pageScrollScript` con fallback de contenedor scrollable interno.
- **Tool Ownership**: OWNER único de `DEFAULT_INTERACTION_PAGE_TOOLS` (`page_click`, `page_scroll`, `page_listen_event`, `page_select_dropdown`, `page_read_text`, `page_list_links`, `page_list_menu_items`, `page_list_form_items`, `page_fill_form`, `page_fill_field`) vía `interaction.page.call` -> `interaction.page.result` / `interaction.page.error`
- **Inputs**: `interaction.page.click`, `interaction.page.scroll`, `interaction.page.listen-event`, `interaction.page.select-dropdown`, `interaction.page.read-text`, `interaction.page.list-links`, `interaction.page.list-menu-items`, `interaction.page.list-form-items`, `interaction.page.fill-form`, `interaction.page.fill-field`, `interaction.page.get-map`, `communication.changed`
- **Outputs**: `interaction.page.clicked`, `interaction.page.scrolled`, `interaction.page.event-captured`, `interaction.page.dropdown-selected`, `interaction.page.text-read`, `interaction.page.links-listed`, `interaction.page.menu-items-listed`, `interaction.page.form-items-listed`, `interaction.page.form-filled`, `interaction.page.field-filled`, `interaction.page.map-extracted` (persisting compact `<url>: <page_map>` in `nhiko:interaction-page:maps`), `interaction.page.result` (returning real text/link/menu excerpts in `summary`), `interaction.page.error`, `communication.set`

### [SidePanel](file:///Users/milos/Documents/workspace/nhiko/packages/capabilities/side-panel/SUMMARY.md) (`@nhiko/capability-side-panel`)
- **ID**: `side-panel` (Base) / `engine-side-panel` (Engine) / `offscreen-side-panel` (Offscreen) / `pages-side-panel` (Pages)
- **Scopes**: Engine / Offscreen / Pages (`./engine`, `./engine/offscreen`, `./pages`, `./constants`, `./types`, `./schema`, `./scoring`, `./renderer`) + Native Chrome Side Panel (`app/sidepanel/index.mts` → `dist/app/sidepanel/index.html`)
- **AIM**: Gestionar y mostrar los pisos guardados por el usuario en un panel lateral híbrido (drawer acoplado en Shadow DOM sobre la pestaña `http(s)://` activa para apertura 100% automática por voz sin restricción de gesto, más Chrome Side Panel nativo sincronizado vía `chrome.storage.local` accesible desde el botón `★ Pisos` en Document PiP) con puntuación determinista (`< 1 ms`, 0 LLM) de ajuste a requisitos (`0-100%`, 1–5 ★ estrellas automáticas y chips por criterio `price`/`zone`/`rooms`/`bathrooms`/`area`/`mustHave`/`dealBreakers`) editable manualmente a 1–5 ★ con reset a automático (`↺`). Se abre automáticamente tras `save_property` (`@onStorageChanged('user-data.result')`) o bajo petición/confirmación del usuario (`open_saved_properties` / `close_saved_properties`).
- **Tool Ownership**: OWNER único de `DEFAULT_SIDE_PANEL_TOOLS` (`open_saved_properties`, `close_saved_properties`) vía `side-panel.call` → `side-panel.result` / `side-panel.error`
- **Inputs**: `side-panel.open`, `side-panel.close`, `side-panel.refresh`, `side-panel.rate`, `side-panel.remove`, `communication.changed` (`side-panel.call`, `user-data.result`, `user-data.snapshot`)
- **Outputs**: `side-panel.opened`, `side-panel.closed`, `side-panel.updated`, `side-panel.error`, `communication.set`

### [Storage](file:///Users/milos/Documents/workspace/nhiko/packages/capabilities/storage/SUMMARY.md) (`@nhiko/capability-storage`)
- **ID**: `storage` / `engine-storage` (Engine) / `offscreen-storage` (Offscreen) / `page-storage` (Pages) / `shard-storage` (Shard)
- **Scopes**: Engine / Offscreen / Pages / Shard (`./engine`, `./engine/offscreen`, `./pages`, `./shard`, `./constants`, `./types`, `./schema`, `./facade`)
- **AIM**: Persistir y consultar datos en almacenamiento local con soporte reactivo y fachada unificada (`StorageFacade`), operando de forma transparente sobre `chrome.storage.local` en todos los contextos de Chrome MV3 (Service Worker, Offscreen, Pages, Shards) con fallback automático a `window.localStorage` o `Map` en memoria
- **Inputs**: `storage.get` (`handleGet`), `storage.set` (`handleSet`), `storage.remove` (`handleRemove`), `storage.clear` (`handleClear`)
- **Outputs**: `storage.got`, `storage.set-completed`, `storage.removed`, `storage.cleared`, `storage.changed`, `storage.error`
- **Facade API**: Métodos directos asíncronos (`storage.get`, `storage.set`, `storage.remove`, `storage.clear`, `storage.has`, `storage.onChanged`) y funciones standalone (`storageGet`, `storageSet`, `storageRemove`, `storageClear`, `storageHas`, `storageWatch`)

### [SessionMemory](file:///Users/milos/Documents/workspace/nhiko/packages/capabilities/session-memory/SUMMARY.md) (`@nhiko/capability-session-memory`)
- **ID**: `session-memory`
- **Scopes**: Engine / Offscreen (`./engine`, `./engine/offscreen`, `./constants`, `./schema`, `./types`)
- **AIM**: Persist single-state conversational session memory (`nhiko.assistant.session.memory` over `chrome.storage.local` / `localStorage`, canonical status `'active'` with `activeContext: { pageTitle?, pageFacts?, openQuestion? }`, seamlessly migrating legacy `'speech' | 'onboarding' | 'navigate' | 'interaction' | 'analyze' | 'results'` sessions via `normalizeLegacySessionMemoryPayload`), record deduplicated turns (`appendConversationTurn`), plan `Setup -> Explore` transitions (`resolveExploreTransitionPlan`), and execute automatic quota rotation (`>= 75%` or `overflow`) over older turns via Chrome Built-in AI `Summarizer` with non-duplicating extractive fallback (`buildExtractiveFallbackSummary` + `formatRotationStateContextBlock` + `buildExploreRotationSeedPrompts` using `QUOTA_ROTATION_SEED_ACK`).
- **Inputs**: `session-memory.hydrate`, `session-memory.persist`, `session-memory.rotate-quota`, `session-memory.confirm-rotated`, `session-memory.reset-rotation`
- **Outputs**: `session-memory.hydrated`, `session-memory.persisted`, `session-memory.rotation-ready`, `session-memory.error`

### [FirebaseAi](file:///Users/milos/Documents/workspace/nhiko/packages/capabilities/firebase-ai/SUMMARY.md) (`@nhiko/capability-firebase-ai`)
- **ID**: `firebase-ai` (Engine) / `offscreen-firebase-ai` (Offscreen)
- **Scopes**: Engine / Offscreen (`./engine`, `./engine/offscreen`, `./constants`, `./schema`, `./types`)
- **AIM**: Encapsular Firebase AI Logic (`firebase/ai`), Auth anónima MV3 (`firebase/auth/web-extension` + `inMemoryPersistence` compartida por `app.name` sin *polling* IndexedDB) y App Check seguro para MV3 (`CustomProvider` / debug sin reCAPTCHA remoto) para ejecutar inferencia híbrida real (*on-device* Gemini Nano + nube Gemini Flash vía `HybridParams` `PREFER_IN_CLOUD` / `PREFER_ON_DEVICE` con `onDeviceParams` + `responseConstraint` y telemetría `⚡ on-device` vs `☁️ in-cloud`), streaming `ReadableStream<string>` con watchdog de arranque (`8s`), primer chunk e inactividad entre chunks (`6s`), timeouts diferenciados (`7s` fast / `18s` reasoning) y 1 reintento automático ante fallos transitorios, y *tool calling* nativo (`functionDeclarations`, forzado a `ONLY_IN_CLOUD`) con almacenamiento de instancias en `WeakMap`
- **Inputs**: `firebase-ai.configure`, `firebase-ai.check-availability`, `firebase-ai.infer`, `firebase-ai.stream`, `firebase-ai.abort`, `firebase-ai.destroy`
- **Outputs**: `firebase-ai.ready`, `firebase-ai.availability`, `firebase-ai.inferred`, `firebase-ai.streamed`, `firebase-ai.aborted`, `firebase-ai.error`



---

## 2. UCAs Catalog (`packages/ucas/*`)

### [App UCA](file:///Users/milos/Documents/workspace/nhiko/packages/ucas/app/SUMMARY.md) (`@nhiko/uca-app`)
- **ID**: `nhiko` (Engine) / `NhikoPage` (Pages)
- **Scopes**: Engine / Pages (`./engine`, `./pages`, `./types`, `./schema`)
- **AIM**: Root orchestrator coordinating lifecycle, communications, and extension entry points
- **Catalogs**:
  - In Engine: `Browser`, `Communication`, `EngineRuntime`, `EngineInteractionPage`, `EngineSidePanel`, `EngineNavigationUca`, `EngineUserDataUca`
  - In Pages: `Browser`, `Communication`, `PageMedia`, `PagesTelemetry`, `OnboardingUca`, `SetupUca`, `ExploreUca`, `PagesAssistantUca`
- **Reactions**:
  - In Engine: `browser.detected`, `browser.online`, `browser.offline`, `runtime.installed`, `runtime.icon.clicked`, `communication.changed`
  - In Pages: `browser.detected`, `browser.online`, `browser.offline`, `communication.set-completed`, `onboarding.rendered`, `onboarding.event`, `setup.rendered`, `setup.event`, `setup.request-mic`, `setup.select-device`, `explore.rendered`, `explore.pip-opened`, `explore.pip-closed`, `explore.event`, `media.status`, `media.devices`, `assistant.suitability`, `assistant.progress`, `assistant.available`, `assistant.ready`, `assistant.stream`, `assistant.spoken`, `assistant.error`, `speech-recognition.chunk`, `speech-recognition.error`
- **Emissions**:
  - In Engine: `browser.detect`, `runtime.open-page`, `communication.get`, `communication.set`
  - In Pages: `browser.detect`, `communication.get`, `communication.set`, `onboarding.render`, `setup.render`, `setup.update`, `setup.mic-granted`, `setup.mic-denied`, `explore.render`, `explore.update`, `media.query`, `media.request`, `media.select-device`, `assistant.check-suitability`, `assistant.configure`, `assistant.download`, `assistant.prepare`, `assistant.think`
- **Decorators**: `@onDispositionChanged('online')` para sincronización en Engine/Page, `@onDispositionPresent('browser')` en Page para hidratar `'user-data.snapshot'` vía `communication.get`, `@onDispositionEqual('reason', 'install')` en Engine para apertura de página en instalación aislada de `handleInstalled`, y `@onDispositionEqual('step', 'explore')` en Page para persistir setup completado en `localStorage`, sincronizar la escucha activa (`assistant.listen`) hacia Session Storage vía `Communication`, y pulsar `explore.render` (con `language` y `latestUserRequirements`). Dominio exclusivo de `PageAppUca`: Punto único de verdad y orquestación centralizada de `PagesAssistantUca` y custodia de la máquina de estados (`buildStateMachine()`, `formatActionPrompt()`), desacoplando totalmente las vistas de presentación (`SetupUca`, `OnboardingUca`, `ExploreUca`) de la inferencia y ciclo de vida de IA, indicando en el paso 2 el micrófono predeterminado seleccionado y reaccionando oralmente mediante `cambio_microfono` a selecciones dinámicas en el dropdown interactivo.

### [Assistant UCA](file:///Users/milos/Documents/workspace/nhiko/packages/ucas/assistant/SUMMARY.md) (`@nhiko/uca-assistant`)
- **ID**: `assistant` (Engine / Pages) / `offscreen-assistant` (Offscreen)
- **Scopes**: Engine / Offscreen / Pages (`./engine`, `./engine/offscreen`, `./pages`, `./constants`, `./types`, `./schema`)
- **AIM**: Conversational voice orchestrator owning the single-state session (`ConversationSession` with status `'active'`, `requirements`, `activePageTitle`, `activeContext: { pageTitle?, pageFacts?, openQuestion? }` preserving up to `480` chars of `pageFacts`, `hasNavigated`, `dialogs`). Runs local Gemini Nano (`LOCAL_FIRST`) during private Setup (`{ speech }`) and switches automatically to **cloud-first Gemini Flash streaming (`LlmRoutingPolicy.REMOTE_FIRST`, `LlmIntent.CONVERSATIONAL`)** upon Explore PiP open (`{ reasoning, speech }`, reverting to `LOCAL_FIRST` on PiP close with automatic local Nano fallback when offline). Uses a compact `##`-delimited 2-block JSON `SystemPrompt` (`ASSISTANT_RULES` with warm conversational 8–16 word phrasing and `Facts` + `Links` grounding + `RESPONSE_SCHEMA`), live incremental `llm.append` with clean plain-prose `[PAGE_LOADED_SUMMARY]` lines (`Page`, `Facts`, `Filters`, up to 8 `Links`), and single-turn `<context>` + `<user>` + `<directive>` fusion on `isFinal` at `t = 0 ms`. Stages Explore turns (with `recentDialogs`, `previousAssistantQuestion`, `activePageTitle`, `requirements`) in `stagedBrainTurnPayload` and pulses `brain.turn` (enriched with `assistantSpeech` and `reasoning`) directly inside `handleOffscreenLlmIntent` to `OffscreenBrainUca` (Sistema 2). Injects background updates silently via `llm.append` and enqueues presentation-worthy Brain results (`page_loaded_summary`, `reasoning_analysis`, `get_requirements`, and read/inspection tools) in `pendingBrainQueue` without vocal barge-in, playing Cloud `spokenSummary` directly via `voice.speak` + PiP `assistant.stream` with silent `facts` + `[ASSISTANT_PRESENTED]` `llm.append`, cancelling stale in-flight TTS via `voiceStopRequestId` → `voice.stop` when a rapid new `isFinal` turn supersedes `thinking`/`speaking`, recovering actively on `llm.error` (`handleOffscreenLlmError` speaking localized recovery prompt or returning to `'listening'`) and empty-speech `llm.intent` / `voice.error`, and deferring `>= 75%` quota rotation cleanly to `handleVoiceSpoken`.
- **Statuses**: `downloading`, `downloaded`, `preparing`, `ready`, `speaking`, `thinking`, `waiting`, `typing`, `listening`
- **Catalogs**: `Communication`, `LlmUca` / `OffscreenLlmUca`, `OffscreenHearingUca`, `OffscreenVoiceUca`, `OffscreenSessionMemory`, `OffscreenBrainUca`
- **Inputs**: `assistant.configure`, `assistant.check-suitability`, `assistant.download`, `assistant.prepare`, `assistant.speak`, `assistant.think`, `assistant.wait`, `assistant.type`, `assistant.listen`, `assistant.append`, `llm.status`, `llm.progress`, `llm.session-created`, `llm.response`, `llm.streamed`, `llm.intent`, `llm.quota`, `llm.error`, `hearing.stream`, `voice.speaking`, `voice.spoken`, `voice.stopped`, `voice.error`, `session-memory.hydrated`, `session-memory.rotation-ready`, `session-memory.error`, `brain.completed`, `brain.page-changed`, `brain.session-updated`, `brain.sync-updated`, `brain.cancelled`, `brain.failed`, `communication.changed`
- **Outputs**: `assistant.suitability`, `assistant.progress`, `assistant.available`, `assistant.ready`, `assistant.stream`, `assistant.transcript`, `assistant.response`, `assistant.downloaded`, `assistant.speaking`, `assistant.spoken`, `assistant.thinking`, `assistant.thought`, `assistant.waiting`, `assistant.typing`, `assistant.typed`, `assistant.listening`, `assistant.listened`, `assistant.error`, `hearing.start`, `hearing.stop`, `hearing.feed-stream`, `hearing.feed-spoken`, `llm.configure`, `llm.download`, `llm.available`, `llm.stream`, `llm.create-session`, `llm.append`, `llm.cancel`, `voice.setup`, `voice.stream`, `voice.speak`, `voice.stop`, `session-memory.hydrate`, `session-memory.persist`, `session-memory.rotate-quota`, `session-memory.confirm-rotated`, `session-memory.reset-rotation`, `brain.turn`, `brain.cancel`, `brain.set-sync`, `communication.set`
- **Decorators**: Zero class fields (`UCA_NO_INSTANCE_FIELDS`), zero `async`/`await`, `Single Return`, and strict `1 Handler = 1 Pulso` (`onAppendRequestIdChanged` precedes `onThinkRequestIdChanged` guaranteeing FIFO `llm.append -> llm.stream`).

### [Brain UCA](file:///Users/milos/Documents/workspace/nhiko/packages/ucas/brain/SUMMARY.md) (`@nhiko/uca-brain`)
- **ID**: `offscreen-brain` (Offscreen)
- **Scopes**: Offscreen (`./engine/offscreen`, `./constants`, `./schema`, `./types`)
- **AIM**: Unified cloud **Sistema 2** planner, page analyzer, and real-estate reasoning orchestrator innervated by `OffscreenAssistantUca`. Holds the **single** cloud `OffscreenLlmUca` (`REMOTE_ONLY`, `syncCatalog`-safe empty `disposition.aim.body: {}` across `Brain`, `Dispatcher`, `Navigation`, and `LlmUca`) in Offscreen and delegates execution to two **0-LLM** deterministic child UCAs: `OffscreenDispatcherUca` (UserData + InteractionPage + SidePanel) and `OffscreenNavigationUca` (browser navigation + `NavigationSession`). Plans 0..3 ordered actions per user turn (`save_*` ordered before `search`/`navigate`/`page_click`, navigating directly on rejected-zone requests without redundant city-only `save_requirements`, including `pageMap.url` on non-SERP listings for `save_property` and exposing `open_saved_properties`/`close_saved_properties`) via parallel native `functionCalls` (`LlmIntent.TOOLING`) with explicit `hasNavigated` in `[BRAIN_REQUEST]` (scoped strictly to active Explore navigation via `exploreNavigated` / `activePageTitle`, resetting on `pip-opened`/`pip-closed` and omitting stale pre-Setup history so pre-Explore tabs never poison Turn-1 search or block `turn_plan_followup`), initial navigation tool scoping (`search`/`navigate`/`open_tab` prioritized next to `save_requirements` when `!hasTrackedTab`), and a 1-step ReAct follow-up safety net (`turn_plan_followup`, merging freshly persisted `save_requirements` `args` synchronously into `effectiveRequirements`) if `save_requirements` completes alone with saved `zones` while `!hasNavigated` (non-skipped) or on a SERP without in-page housing filters (even when `Dispatcher` skips an ungrounded `save_requirements`). Eliminates `search` vs `page_click` collisions by inspecting live structural `pageMap` (`[data-nhiko-id="..."]` selectors, omitting noisy SERP controls and portal contact/lead/recommendation inputs & forms by probing `label`/`placeholder`/`name`/`id`/`selector`, keeping up to `16` visible prioritized `buttons`, and warning on invalid `interaction.page.map` payloads instead of silently dropping them) alongside `navigationSession`, `requirements`, `recentDialogs`, and `assistantSpeech`, using a static byte-identical `systemInstruction` (referencing attached native `functionDeclarations` instead of duplicating `TOOLS` descriptions) to cut ~1,100–1,300 input tokens/turn and maximize Gemini implicit prefix caching. Summarizes settled `interaction.page.map` snapshots (`page_loaded_summary`, tab-scoped `pageKey` + rolling `recentAutoSummarizedPageKeys` dedupe across tab drags, gated by `autoSummarizeEnabled && llmSessionReady`, contact-form inputs excluded), supersedes obsolete in-flight `reasoning`/`page_summary` inferences (`llm.cancel` + immediate `turn_plan`) whenever a new user `brain.turn` arrives without active tool execution, and heavy read-tool outputs (`page_read_text`, `page_list_links`, `get_tabs`, `get_navigation_history`, `query_*`) into dual JSON `{ spoken, facts }` (`LlmIntent.CONVERSATIONAL`, `gemini-3.5-flash-lite` with `thinkingLevel: MINIMAL`, language-locked via `buildBrainPageAnalysisSystemInstruction(language)` flagging candid `maxPrice` budget gaps, reinforcing paired locale question punctuation, and outputting `<= 480`-char complete factual inventory across `visibleText` + `visibleLinks`) for direct Piper playback without regeneration, promotes post-`page_click` page loads within `6000 ms` from `'manual'` to `'assisted'`, auto-summarizes active `pageMap` whenever `OffscreenNavigationUca` skips an identical active search (`duplicateSearch: true`) to avoid silent dead-ends, and executes deep comparative/valuation/mortgage reasoning (`LlmIntent.REASONING`, `buildBrainReasoningSystemInstruction(language)`) whenever `turn.reasoning === true`.
- **Catalogs**: `Communication`, `OffscreenLlmUca`, `OffscreenDispatcherUca`, `OffscreenNavigationUca`
- **Inputs**: `brain.turn`, `brain.cancel`, `brain.set-sync`, `brain.get-session`, `llm.status`, `llm.session-created`, `llm.response`, `llm.error`, `dispatcher.completed`, `dispatcher.failed`, `navigation.completed`, `navigation.page-changed`, `navigation.session-updated`, `navigation.sync-updated`, `navigation.cancelled`, `navigation.failed`, `communication.changed`
- **Outputs**: `brain.completed`, `brain.page-changed`, `brain.session-updated`, `brain.sync-updated`, `brain.cancelled`, `brain.failed`, `llm.configure`, `llm.infer`, `llm.cancel`, `dispatcher.execute`, `dispatcher.cancel`, `navigation.execute`, `navigation.cancel`, `navigation.set-sync`, `navigation.get-session`

### [Navigation UCA](file:///Users/milos/Documents/workspace/nhiko/packages/ucas/navigation/SUMMARY.md) (`@nhiko/uca-navigation`)
- **ID**: `engine-navigation` (Engine / Service Worker) / `offscreen-navigation` (Offscreen)
- **Scopes**: Engine / Offscreen (`./engine`, `./engine/offscreen`, `./constants`, `./schema`, `./types`)
- **AIM**: Deterministic **0-LLM** browser navigation executor and `NavigationSession` manager innervated by `OffscreenBrainUca` (Offscreen) and `AppUca` (Engine). Executes explicit navigation tool calls (`navigation.execute({ requestId?, language?, tool, args?, visitContext? })`), maintains ONLY active Chrome tab/window references (`currentTabId` strictly from `tab.id`, `currentWindowId` strictly from `tab.windowId`/`win.id` — zero cached tab/window arrays, plus stale-window retry on `tabs.create`), persists contextual visit history `{ url, title, query, context }` (`nhiko:navigation:session`) and Assistant sync flag (`nhiko:navigation:sync`) directly via reactive `@nhiko/capability-storage` signals (`storage.get` / `storage.set` with FIFO queue serialization), and observes live assisted and manual browser navigation via `EngineTabs` / `EngineWindows` (filtering `chrome-extension://`, `chrome://`, and PiP windows, resetting pre-Explore `currentTabId`/`history` on `pip-opened` via `reset_explore_context` anchored to the Explore host window so Turn-1 `search` opens a fresh tab without hijacking pre-Setup tabs, and never selecting inactive background tabs in `handleWindowGot`).
- **Catalogs**: `EngineNavigationUca` (`Communication`, `EngineTabs`, `EngineWindows`); `OffscreenNavigationUca` (`Communication`, `OffscreenStorage`)
- **Inputs**: `navigation.execute`, `navigation.cancel`, `navigation.set-sync`, `navigation.get-session`, `storage.got`, `storage.set-completed`, `storage.error`, `communication.changed`
- **Outputs**: `navigation.completed`, `navigation.page-changed`, `navigation.session-updated`, `navigation.sync-updated`, `navigation.cancelled`, `navigation.failed`, `storage.get`, `storage.set`, `tabs.*`, `windows.*`, `communication.set`

### [Voice UCA](file:///Users/milos/Documents/workspace/nhiko/packages/ucas/voice/SUMMARY.md) (`@nhiko/uca-voice`)
- **ID**: `voice` (Pages) / `offscreen-voice` (Offscreen)
- **Scopes**: Engine Offscreen / Pages (`./engine/offscreen`, `./offscreen`, `./pages`, `./constants`, `./types`, `./schema`)
- **AIM**: Orquestador cognitivo de síntesis de voz que desacopla drivers de audio, priorizando el motor neuronal Piper VITS en WASM con modelo propio empaquetado de Nhiko (`nhiko.onnx`, 100% local, cero backend ni llamadas de red), con fallback automático a Web Speech restringido estrictamente a voces locales (`localOnly: true`) si Piper no está disponible
- **Catalogs**: `OffscreenPiper` (`@nhiko/capability-piper/engine/offscreen` en Offscreen), `OffscreenWebSpeech` (`@nhiko/capability-web-speech/engine/offscreen` en Offscreen), `PagesWebSpeech` (`@nhiko/capability-web-speech/pages` en Pages)
- **Inputs**: `voice.setup` (`handleSetup`), `voice.stream` (`handleStream`), `voice.speak` (`handleSpeak`), `voice.stop` (`handleStop`), `voice.pause` (`handlePause`), `voice.resume` (`handleResume`), `voice.check-suitability` (`handleCheckSuitability`), y reacciones a los drivers (`piper.ready`, `piper.speaking`, `piper.spoken`, `piper.stopped`, `piper.paused`, `piper.resumed`, `piper.suitability`, `piper.error`, `web-speech.setup-completed`, `web-speech.spoken`, `web-speech.stopped`, `web-speech.paused`, `web-speech.resumed`, `web-speech.suitability`, `web-speech.error`)
- **Outputs**: `voice.setup-completed`, `voice.speaking`, `voice.spoken`, `voice.stopped`, `voice.paused`, `voice.resumed`, `voice.suitability`, `voice.error`, y comandos hacia el driver activo (`piper.prepare`, `piper.stream`, `piper.speak`, `piper.stop`, `piper.pause`, `piper.resume`, `piper.check-suitability` / `web-speech.*`)
- **Decorators**: `@onDispositionEqual('driver', VoiceDriver.WEB_SPEECH)` para conmutar al respaldo Web Speech (con `localOnly: true`), `@onDispositionChanged('speakingEventId')` para emitir `voice.speaking` incluso al solaparse locuciones sin `spoken`/`stopped` previos (con reset a `speaking: false, paused: false` en todos los handlers terminales: `spoken`, `stopped`, `error`), y `@onDispositionChanged` (`lastSpoken`, `lastStopped`, `lastDriverError`) para emitir `voice.spoken`, `voice.stopped` y `voice.error` respetando estrictamente el invariante `1 Handler = 1 Pulso` (`multiPulse: 0`) y `Single Return`.

### [LLM UCA](file:///Users/milos/Documents/workspace/nhiko/packages/ucas/llm/SUMMARY.md) (`@nhiko/uca-llm`)
- **ID**: `llm` (Engine) / `offscreen-llm` (Offscreen)
- **Scopes**: Engine / Offscreen (`./engine`, `./engine/offscreen`, `./constants`, `./types`, `./schema`)
- **AIM**: Orquestar modelos de lenguaje locales (`PromptApiUca`) y remotos/híbridos (`FirebaseAi` vía Firebase AI Logic `HybridParams`: `PREFER_IN_CLOUD` para Explore/análisis/razonamiento con fallback automático *on-device* ante fallos de red, `PREFER_ON_DEVICE` para rutas locales híbridas, y `ONLY_IN_CLOUD` para `functionDeclarations` nativas) con streaming, política `LlmRoutingPolicy.REMOTE_FIRST` con historial alternado `cloudHistory` (compactado al cerrar cada turno eliminando `<directive>`, `<context>`, `<requirements_updated>` y JSON verboso de navegación, con ventana deslizante `MAX_CLOUD_HISTORY_MESSAGES = 12`) y fallback automático a `PromptApi` sin red, tooling nativo desacoplado (serializando múltiples `functionCalls` como `{"actions":[...]}` para turnos multi-acción de `OffscreenBrainUca`), fallback automático entre drivers y mutación atómica sin variables de clase
- **Statuses**: `LlmStatus` enum (`not-available`, `available`, `downloading`, `ready`, `inferring`, `streaming`, `error`)
- **Drivers & Providers**: `LlmDriver` enum (`prompt-api`, `gemini`), `LlmProvider` enum (`local`, `remote`)
- **Policies & Intents**: `LlmRoutingPolicy` enum (`auto`, `local-only`, `local-first`, `remote-only`), `LlmIntent` enum (`auto`, `fast`, `conversational`, `reasoning`, `tooling`, `private`)
- **Suitability**: Diagnóstico y verificación de hardware local (`score`, `isLocalFeasible`, `promptApiStatus`, `hasWebGpu`, `ramGb`, `freeStorageMb`, `recommendation`)
- **Catalogs**: `Communication`, `StreamTransformer`, `PromptApiUca`, `FirebaseAi` (`EngineFirebaseAi` / `OffscreenFirebaseAi`)
- **Invariants**: Zero class fields (`LlmBody`), Single Return per Method, `1 Handler = 1 Pulso`, sole owner of model-specific parameters via `LLM_INTENT_PARAMETER_PROFILES` (`temperature`, `topK`, `thinkingLevel`, `maxTokens` resolved from `LlmIntent` so consumer UCAs stay model-agnostic), reactive `WritableStream` ingestion of partial appends (`!chunk.isFinal && chunk.delta` -> `prompt-api.append` supporting both `activeSession` FIFO `pendingAppends` and per-turn `draftCloneSession` appends via `useFreshClone`/`resetDraftClone`), and final turn-closing inference forwarding `useFreshClone`/`adoptDraftClone`/`fallbackPrompt` per chunk without full-transcript re-sending.
- **Inputs**: `llm.configure`, `llm.available`, `llm.download`, `llm.create-session`, `llm.infer`, `llm.stream`, `llm.append`, `llm.cancel`, `llm.clear`, `llm.destroy`, `prompt-api.*`, `firebase-ai.*`, `stream-transformer.transformed`, `stream-transformer.intent`
- **Outputs**: `llm.status`, `llm.progress`, `llm.session-created`, `llm.response`, `llm.streamed`, `llm.stream-chunk`, `llm.intent` (`{ speech?, navigationAim?, stateUpdate }`), `llm.tokens`, `llm.quota`, `llm.error`, `prompt-api.*`, `firebase-ai.*`, `communication.set`
- **Decorators**: `@onDispositionEqual('status', value)`, `@onDispositionChanged('appendFlushId')` preceding `@onDispositionChanged('activeStreamExecutionId')`, `@onDispositionChanged('sessionCreationId')`, `@onDispositionChanged('sessionCreatedEventId')`, `@onDispositionChanged('activeInferExecutionId')`, `@onDispositionChanged('cancelExecutionId')`, `@onDispositionChanged('firebaseConfigureExecutionId')`, `@onDispositionChanged('firebaseInferExecutionId')`, `@onDispositionChanged('firebaseStreamExecutionId')`, `@onDispositionChanged('firebaseCancelExecutionId')`, `@onDispositionPresent` for `downloadProgress`, `activeStreamAccumulated`, `tokenUsage`, `lastError`, and `@onDispositionChanged('status')`

### [StreamTransformer Capability](file:///Users/milos/Documents/workspace/nhiko/packages/capabilities/stream-transformer/SUMMARY.md) (`@nhiko/capability-stream-transformer`)
- **ID**: `stream-transformer`
- **Scopes**: Engine / Offscreen (`./engine`, `./engine/offscreen`, `./constants`, `./types`, `./schema`)
- **AIM**: Demultiplex incremental JSON streams (`{ navigation?, reasoning?, speech, navigationAim? }` and legacy `{ speech, stateUpdate }`) in real time into live `speechStream` / `chatStream` Web Streams (`MAX_SPEECH_FIELD_CHARS = 1200` + inline loop abort) and flat single-state turn intents (`{ speech?, navigation?: boolean, reasoning?: boolean, navigationAim?, stateUpdate }`)
- **Inputs**: `stream-transformer.transform` (with `expectIntent?: boolean`)
- **Outputs**: `stream-transformer.transformed` (`{ stream, speechStream, chatStream, streamId }`), `stream-transformer.intent` (`{ speech?, navigationAim?, stateUpdate }`), `stream-transformer.error`

### [Hearing UCA](file:///Users/milos/Documents/workspace/nhiko/packages/ucas/hearing/SUMMARY.md) (`@nhiko/uca-hearing`)
- **ID**: `hearing` (Pages) / `offscreen-hearing` (Offscreen)
- **Scopes**: Engine Offscreen / Pages (`./engine/offscreen`, `./offscreen`, `./pages`, `./constants`, `./types`, `./schema`)
- **AIM**: Orquestador cognitivo de escucha activa (simétrico a `@nhiko/uca-voice`) que desacopla y coordina la detección acústica neuronal local (`@nhiko/capability-silero-vad` sobre WebRTC AEC3) con la API nativa `@nhiko/capability-speech-recognition` (`skipMicProbe: true` cuando `SileroVad` está activo), gobernando la puerta Half-Duplex durante la locución TTS, el barge-in acústico determinista (~128–250 ms), el acumulador semántico de turnos (descartando ruido ASR monoletra alfabético y muletillas puras aisladas de vacilación `PURE_HESITATION_FILLER_PATTERN` con retención extendida `HESITATION_FILLER_HOLD_MS = 1400 ms` en `sealTurn`, más resultados `isFinal` tardíos re-tokenizados estrictamente dentro de `2200 ms` tras el sellado sin voz física vía `isLateSealedDuplicate`, sin bloqueo permanente de frases repetidas entre turnos), el watchdog cruzado VAD→STT (`2600 ms` en habla activa / `1200 ms` al concluir sin segmentos, reciclando con `speech-recognition.resume({ force: true })` y cooldown `4000 ms`) y sellado dinámico acelerado (400–450 ms) para respuestas breves y confirmaciones tras fin de fonación física
- **Catalogs**: `OffscreenSileroVad` + `OffscreenSpeechRecognition` (en Offscreen), `PagesSileroVad` + `PagesSpeechRecognition` (en Pages)
- **Inputs**: `hearing.start` (`handleStart`), `hearing.stop` (`handleStop`), `hearing.abort` (`handleAbort`), `hearing.feed-stream` (`handleFeedStream`), `hearing.feed-spoken` (`handleFeedSpoken`), y reacciones a los hijos (`silero-vad.*`, `speech-recognition.*`)
- **Outputs**: `hearing.stream` (`ReadableStream<TranscriptDelta>` con `bargeIn: true` ante interrupción vocal), `hearing.started`, `hearing.stopped`, `hearing.error`, y comandos hacia `silero-vad.*` y `speech-recognition.*`


### [Prompt API UCA](file:///Users/milos/Documents/workspace/nhiko/packages/ucas/prompt-api/SUMMARY.md) (`@nhiko/uca-prompt-api`)
- **ID**: `prompt-api`
- **Scopes**: Engine / Offscreen / Pages (`./engine`, `./engine/offscreen`, `./pages`, `./constants`, `./types`, `./schema`)
- **AIM**: Orquestar el acceso a Chrome Built-in AI (Gemini Nano / LanguageModel) como UCA coordinando Service Worker y Offscreen íntegramente a través de `disposition` (`updateDisposition` + `@onDispositionChanged` + `@onStorageChanged` vía `Communication`), inyectando siempre `systemInstruction` como `{ role: 'system' }` en `initialPrompts`, serializando `append`, `stream` e `infer` de forma 100% reactiva por eventos sobre `disposition` mediante `applyQueueTransition` + sombra síncrona `latestQueueState` (`WeakMap`, inmune a sobrescrituras de `pendingAppends` cuando `prompt-api.append` y `prompt-api.stream` llegan en el mismo tick; `pendingAppends` → `pendingStreamPayload` → `pendingInferPayload` sin promesas manuales `IN_FLIGHT_APPENDS`/`streamIdleResolvers`), soportando pre-calentamiento incremental por turno sobre `draftCloneSession` (`append({ useFreshClone, resetDraftClone })` protegido por `draftCloneEpoch` y adoptado en `stream({ useFreshClone, adoptDraftClone, fallbackPrompt })` con recuperación automática sobre clon fresco y destrucción limpia en `abort`/`destroy`/`createSession`), y creaciones vía `runTrackedCreateSession` + `inFlightCreateSessions` + `isCreatingSession` (saneando preventivamente URLs crudas con `sanitizeConversationalUrls`, hidratando `activeSession` con `seedPrompts` antes de emitir `prompt-api.session-created` sin tragar `InvalidStateError`, omitiendo el warmup `warmClone` cuando ya existen `seedPrompts` o en recuperaciones silenciosas, forzando `preferFullRecreate = true` tanto en `InvalidStateError` como en `UnknownError`, conservando `lastSeedPrompts` en `recoverStreamReaderAfterFailure`, limpiando `lastQuotaResult` al instalar nueva sesión y deduplicando en `emitQuotaSnapshot` eventos simultáneos `quotaoverflow`/`contextoverflow` y sesiones no activas) con cancelación inmediata por `abortSignal` y cumpliendo estrictamente Cero Variables de Clase, Single Return y 1 Handler = 1 Pulso
- **Catalogs**: `Communication` (`@nhiko/capability-communication/engine`, `engine/offscreen`, `pages`)
- **Inputs**: `prompt-api.check-availability`, `prompt-api.download`, `prompt-api.create-session`, `prompt-api.infer`, `prompt-api.stream`, `prompt-api.append`, `prompt-api.abort`, `prompt-api.destroy`, `communication.changed`
- **Outputs**: `prompt-api.availability`, `prompt-api.progress`, `prompt-api.session-created`, `prompt-api.inferred`, `prompt-api.streamed`, `prompt-api.quota`, `prompt-api.error`, `communication.set`

### [Onboarding UCA](file:///Users/milos/Documents/workspace/nhiko/packages/ucas/onboarding/SUMMARY.md) (`@nhiko/uca-onboarding`)
- **ID**: `onboarding`
- **Scopes**: Pages (`./pages`, `./constants`, `./schema`, `./types`)
- **AIM**: Dar la bienvenida al usuario en Page con el logotipo centrado (56x56px) y nombre "Nhiko App" sobre tarjeta con mensaje y botón de inicio
- **Catalogs**: `Card`, `Picture`, `Heading`, `Paragraph`, `Action`
- **Inputs**: `onboarding.render`, `card.created`, `card.removed`, `picture.created`, `heading.created`, `paragraph.created`, `action.created`, `action.event`
- **Outputs**: `card.render`, `card.remove`, `picture.render`, `heading.render`, `paragraph.render`, `action.render`, `onboarding.rendered`, `onboarding.event`
- **Decorators**: `@onDispositionEqual('status', value)` para cada fase del montaje (`rendering-card`, `rendering-logo`, `rendering-heading`, `rendering-paragraph`, `rendering-action`, `ready`) y desmontaje reactivo (`unmounting` emitiendo `card.remove`, confirmando con `card.removed` y despachando `onboarding.event` hacia `PageAppUca` para dejar `#app` limpio antes de `SetupUca`).

### [Setup UCA](file:///Users/milos/Documents/workspace/nhiko/packages/ucas/setup/SUMMARY.md) (`@nhiko/uca-setup`)
- **ID**: `setup`
- **Scopes**: Pages (`./pages`, `./constants`, `./schema`, `./types`)
- **AIM**: Mostrar y gestionar en Page las configuraciones necesarias para poder comenzar nhiko, actuando como vista pura desacoplada de Assistant y de PiP
- **Catalogs**: `Card`, `Picture`, `Heading`, `Stepper`, `Paragraph`, `DeviceSelector`, `Action`
- **Inputs**: `setup.render`, `setup.update`, `card.created`, `card.removed`, `picture.created`, `heading.created`, `heading.updated`, `stepper.rendered`, `stepper.updated`, `paragraph.created`, `paragraph.updated`, `device-selector.rendered`, `device-selector.updated`, `device-selector.removed`, `device-selector.change`, `action.created`, `action.updated`, `action.event`, `setup.mic-granted`, `setup.mic-denied`
- **Outputs**: `card.render`, `card.remove`, `picture.render`, `heading.render`, `heading.update`, `stepper.render`, `stepper.update`, `paragraph.render`, `paragraph.update`, `device-selector.render`, `device-selector.update`, `device-selector.remove`, `action.render`, `action.update`, `setup.rendered`, `setup.event`, `setup.request-mic`, `setup.select-device`
- **Vista Pura Desacoplada de Assistant y de Document PiP**: SetupUca no cataloga a Assistant ni a DocumentPip. Toda la lógica de máquina de estados (`buildStateMachine()`), diálogo oral, warmup y coordinación cognitiva reside en `PageAppUca`, mientras que la gestión de PiP y la vista de exploración reside en `ExploreUca`. SetupUca se limita a renderizar el DOM del proceso de onboarding técnico y emitir las acciones del usuario (`setup.event`, `setup.request-mic`, `setup.select-device`) y notificaciones del ciclo de vida (`setup.rendered`).
- **Protección contra colisiones de ciclo de vida del DOM (State Guards)**: Todos los handlers de creación (`handleCardCreated`, `handleLogoCreated`, `handleHeadingCreated`, `handleStepperRendered`, `handleParagraphCreated`, `handleActionCreated`, `handleDeviceSelectorRendered`) cuentan con guards estrictos de estado (`if (this.body?.status === SetupStatus.RENDERING_*)`) que impiden que señales tardías o asíncronas del DOM reseteen la máquina de estados.
- **Decorators**: `@onDispositionEqual('status', SetupStatus.*)` para orquestar el flujo secuencial en fases sin `if/else` gobernado estrictamente por constantes de uso (`SetupStatus.RENDERING_STEPPER`, etc., con invariante estricto 1 Handler = 1 Pulso, cero manipulación directa de DOM, y gating estricto de botones interactivos: deshabilitados durante la locución y habilitados únicamente en `ready-model` / `model-spoken`, `ready-to-request-mic` o `ready-to-explore` tras recibir `assistant.spoken`):
  1. **Paso 1 - Configuración de Nhiko + Warmup** (`person`): "Perdone las molestias, estamos preparando a Nhiko en su navegador con privacidad 100% local..." -> comprobación de viabilidad -> botón activo "Iniciar configuración de Nhiko" (`person`) -> al pulsar se deshabilita (`disabled: true`, `muted`), cambia a "Configurando..." y el Stepper transiciona a estado `loading` (spinner dinámico en paso 1) mientras se inicia configuración y descarga (`assistant.configure` -> `assistant.download`) -> precarga paralela de Piper TTS ONNX durante la descarga (`@onDispositionEqual('status', 'downloading')`) erradicando el retraso de arranque en frío -> warmup neuronal (`assistant.prepare`) para precargar pesos y sesión permanente de `LanguageModel` -> el Stepper mantiene el estado `loading` durante el streaming de la presentación oral para dar sensación de carga real -> al comenzar la reproducción física de audio (`assistant.speaking`), `PageAppUca` notifica a Setup `MODEL_AVAILABLE`: el Stepper del paso 1 se completa con checkmark (`✓`), el párrafo muestra "Nhiko ya está configurado" y el botón se mantiene en "Continuar" deshabilitado mientras dura el habla -> únicamente tras concluir la locución física (`assistant.spoken`), `PageAppUca` notifica a Setup `MODEL_SPOKEN`, activando el botón "Continuar" (`ready-model`, `arrow_forward`, habilitado).
  2. **Paso 2 - Presentación y Micrófono** (`mic`): al hacer clic en "Continuar", el Stepper activa el paso 2 (preservando el paso 1 completado con `✓`), el encabezado pasa a "Presentación y Micrófono", el párrafo muestra la explicación de privacidad, se renderiza el selector de dispositivos Material 3 (`DeviceSelector`) con los micrófonos detectados y el botón se inicializa en "Permitir micrófono" desactivado (`disabled: true`, superficie `muted`) mientras Nhiko interviene por voz y texto (`continuar_paso2` -> `assistant.think`). `PageAppUca` inyecta en el prompt y contexto estructurado (`thinkContext`) los dispositivos de audio disponibles y la referencia al selector y botón de autorización para que Nhiko oriente al usuario con pleno conocimiento de los elementos interactivos en pantalla. Al concluir la locución (`assistant.spoken` -> `ready-to-request-mic`), el botón se habilita en superficie `brand`. Al pulsarlo, emite `setup.request-mic` delegando en `PageAppUca`. Al concederse el permiso (`setup.mic-granted`), Step 2 se marca completado con checkmark (`✓`), se desmonta de inmediato el selector de dispositivos (`device-selector.remove`) y se avanza de forma fluida y directa al Paso 3, al culminar la locución (`assistant.spoken`), se habilita el botón "Continuar" (`ready-to-continue-step3`, `arrow_forward`, habilitado) para que el usuario avance conscientemente hacia el Paso 3.
  3. **Paso 3 - Prueba de Voz y Vocalización** (`record_voice_over`): el Stepper activa el paso 3 (`activeStep: 3`, label "Voz", con pasos 1 y 2 en `✓`), el encabezado actualiza a "Prueba de voz", el párrafo presenta la frase de prueba separada visualmente en su propia tarjeta destacada («Hola Nhiko, busca un piso luminoso en el centro») con texto atenuado inicial, el botón se muestra en "Esperando voz..." y Nhiko presenta el paso por voz (`continuar_paso3`). Al concluir la locución, `PageAppUca` activa `SpeechRecognition` en la página (`VOICE_CHECK_LISTENING`) capturando el audio en vivo e iluminando en tiempo real los caracteres y palabras coincidentes en verde (`calculateMatchedTargetLength` y `renderVoiceCheckHtml`) junto con el texto dictado en directo. Al validar la frase hablada por el usuario (o por redundancia léxica), se detiene el reconocimiento, el Stepper marca el Paso 3 completado (`✓`), la tarjeta visual se ilumina al 100% mostrando el distintivo "✅ OK — Frase reconocida correctamente", el botón pasa a `Cargando...` (`disabled: true`), y Nhiko confirma la comprensión clara (`voz_validada`); el botón "Comenzar a explorar" (`picture_in_picture_alt`, superficie `brand`, `disabled: false`) se activa y habilita ÚNICAMENTE tras concluir por completo la locución de confirmación (`assistant.spoken`). En caso de incidencia se muestra el estado "❌ KO — No se pudo verificar la voz". Al pulsar "Comenzar a explorar", SetupUca desmonta `#setup-card` (`card.remove`) y tras confirmarse `card.removed`, emite `setup.event` con `action: 'explore'` para que `PageAppUca` transicione a `ExploreUca` y abra Document PiP.

### [Explore UCA](file:///Users/milos/Documents/workspace/nhiko/packages/ucas/explore/SUMMARY.md) (`@nhiko/uca-explore`)
- **ID**: `explore`
- **Scopes**: Pages (`./pages`, `./constants`, `./schema`, `./types`)
- **AIM**: Gestionar la vista de exploración (`#explore-card`) y el control exclusivo de la ventana flotante Document Picture-in-Picture (`DocumentPip`)
- **Catalogs**: `Card`, `Picture`, `Heading`, `Paragraph`, `Action`, `DocumentPip`
- **Inputs**: `explore.render`, `explore.update`, `card.created`, `picture.created`, `heading.created`, `paragraph.created`, `paragraph.updated`, `action.created`, `action.updated`, `action.event`, `document-pip.opened`, `document-pip.closed`, `document-pip.error`
- **Outputs**: `card.render`, `picture.render`, `heading.render`, `heading.update`, `paragraph.render`, `paragraph.update`, `action.render`, `action.update`, `document-pip.open`, `document-pip.update`, `explore.rendered`, `explore.pip-opened`, `explore.pip-closed`, `explore.event`
- **Invariants**:
  - **Owner Exclusivo de Document PiP**: `ExploreUca` asume la responsabilidad total de abrir, cerrar y controlar Document PiP.
  - **Apertura Síncrona de Document PiP por Gesto de Usuario (`openPipImmediate`)**: Al hacer clic en "Comenzar a explorar" en el Paso 3 de Setup, `PageAppUca` delega de forma inmediata a `ExploreUca.handleRender` con `openPipImmediate: true` dentro de la pila síncrona del evento click del usuario. `ExploreUca` solicita de inmediato la apertura de Document PiP mediante `document-pip.open`, garantizando el token de activación transitorio de usuario del navegador (`navigator.userActivation.isActive`) sin excepciones `NotAllowedError`.
  - **Vista Detrás de la Ventana Flotante y Gating de Botón**: `ExploreUca` monta `#explore-card` detrás de la ventana flotante con el mensaje `EXPLORING_ACTIVE_MESSAGE` y el botón deshabilitado con texto "Ventana flotante activa" (`surface: 'muted'`).
  - **Detección Automática de Cierre de PiP**: Cuando el usuario cierra la ventana flotante (`document-pip.closed`), `ExploreUca` actualiza de forma puramente reactiva el párrafo al mensaje de reanudación `EXPLORING_CLOSED_MESSAGE` y reactiva el botón como **"Volver a explorar"** (`disabled: false`, `surface: 'brand'`).
  - **Reapertura de PiP desde la Página Explore**: Al pulsar "Volver a explorar", `handleActionEvent` pulsa inmediatamente `document-pip.open` en ese nuevo gesto de usuario, reabriendo la ventana flotante y volviendo a deshabilitar el botón como "Ventana flotante activa".
  - **Utilización Estricta de Material Design 3 y Tokens CSS**: Todos los hijos (`Picture`, `Heading`, `Paragraph`, `Action`) se montan en `#explore-card` mediante `parentTo: '#explore-card'` con idénticas cualidades de tokens Material Design 3 utilizadas en Setup, asegurando un renderizado consistente y armónico.
  - **Comprobación de Modelo Activo**: Verifica que `isModelActive !== false` antes de abrir la ventana flotante.
  - **Regla estricta 1 Handler = 1 Pulso**: Cada handler o decorador (`onRenderCardPipOpen`, `onRenderCardMount`) emite estrictamente a lo sumo una señal reactiva sin encadenamientos secundarios, conservando y propagando `language` y `requirements` hacia `DocumentPip`.
  - **Cero manipulación directa del DOM (Zero Direct DOM)**: Toda interacción visual se delega en los UCAs de presentación y Capabilities correspondientes.

### [Dispatcher UCA](file:///Users/milos/Documents/workspace/nhiko/packages/ucas/dispatcher/SUMMARY.md) (`@nhiko/uca-dispatcher`)
- **ID**: `offscreen-dispatcher`
- **Scopes**: Offscreen (`./engine/offscreen`, `./constants`, `./types`, `./schema`)
- **AIM**: Ejecutor WebMCP determinista **0-LLM** en Offscreen innervado por `OffscreenBrainUca` para **UserData** (`user-data.call`), **InteractionPage** (`interaction.page.call`) y **SidePanel** (`side-panel.call`). Recibe acciones explícitas `dispatcher.execute({ tool, args, userMessage? })`, valida permisos, aplica grounding estricto sobre `save_requirements` (`sanitizeGroundedSaveRequirementsArgs`), gestiona cola FIFO y cancelación preservando escrituras `save_*` en *barge-in* (`preservePersistence: true`), y devuelve resúmenes compactos vía `dispatcher.completed` / `dispatcher.failed`.
- **Catalogs**: `Communication`
- **Inputs**: `dispatcher.execute`, `dispatcher.cancel`, `communication.changed` (`user-data.result`, `user-data.error`, `interaction.page.result`, `interaction.page.error`, `side-panel.result`, `side-panel.error`)
- **Outputs**: `dispatcher.completed`, `dispatcher.failed`, `communication.set`

### [UserData UCA](file:///Users/milos/Documents/workspace/nhiko/packages/ucas/user-data/SUMMARY.md) (`@nhiko/uca-user-data`)
- **ID**: `user-data` / `engine-user-data` (Engine) / `pages-user-data` (Pages)
- **Scopes**: Engine / Pages (`./engine`, `./pages`, `./constants`, `./types`, `./schema`)
- **AIM**: Recolector y motor RAG determinista (`< 1 ms`, `0 ms` GPU, cero LLM propio) en `chrome.storage.local` (`unlimitedStorage`) de pisos (con valoración `rating` 1..5, `hasGarage`, `notes` y cálculo automático `matchScore`/`matchStars` vía `@nhiko/capability-side-panel/scoring`), citas, requisitos, perfil de contacto, páginas favoritas y base técnica/hipotecaria (`DEFAULT_USER_DATA_TOOLS`), más `MINIMUM_REQUIREMENT_DEFINITIONS` / `evaluateMinimumRequirements` y helpers puros de grounding/resumen (`sanitizeGroundedSaveRequirementsArgs` con grounding de `zones` y descarte de `operation`/`replace` en confirmaciones puras, `summarizeUserDataResultPayload`) reutilizados por `OffscreenAssistantUca`, `OffscreenBrainUca` y `OffscreenDispatcherUca`.
- **Catalogs**: `Communication`, `Storage`
- **Inputs**: `user-data.save-requirements`, `user-data.save-user-data`, `user-data.get-requirements`, `user-data.save-property`, `user-data.ingest-listings`, `user-data.query-properties`, `user-data.save-appointment`, `user-data.query-appointments`, `user-data.save-favorite-page`, `user-data.query-favorite-pages`, `user-data.build-report`, `user-data.query-advisor-knowledge`, `user-data.save-advisor-knowledge`, `user-data.call`, `communication.changed`
- **Outputs**: `user-data.result`, `user-data.snapshot`, `user-data.error`, `communication.set`

### [Card](file:///Users/milos/Documents/workspace/nhiko/packages/ucas/card/SUMMARY.md) (`@nhiko/uca-card`)
- **ID**: `card`
- **Scopes**: Pages (`./pages`, `./constants`, `./types`, `./schema`)
- **AIM**: Proporcionar una tarjeta Material Design 3 como contenedor estructural sin content directo
- **Catalogs**: `Css`, `Material`, `WebComponent`
- **Inputs**: `card.render`, `card.update`, `card.remove`
- **Outputs**: `card.created`, `card.updated`, `card.removed`, `card.event`, `card.error`

### [Picture](file:///Users/milos/Documents/workspace/nhiko/packages/ucas/picture/SUMMARY.md) (`@nhiko/uca-picture`)
- **ID**: `picture`
- **Scopes**: Pages (`./pages`, `./constants`, `./types`, `./schema`)
- **AIM**: Renderizar imágenes e ilustraciones gráficas optimizadas y vectoriales con atributos visuales y tokens de diseño Material Design 3
- **Catalogs**: `Css`, `Material`, `WebComponent`
- **Inputs**: `picture.render`, `picture.update`, `picture.remove`
- **Outputs**: `picture.created`, `picture.updated`, `picture.removed`, `picture.event`, `picture.error`

### [Heading](file:///Users/milos/Documents/workspace/nhiko/packages/ucas/heading/SUMMARY.md) (`@nhiko/uca-heading`)
- **ID**: `heading`
- **Scopes**: Pages (`./pages`, `./constants`, `./types`, `./schema`)
- **AIM**: Aplicar la escala tipográfica Material Design 3 según importance para encabezados
- **Catalogs**: `Css`, `Material`, `WebComponent`
- **Inputs**: `heading.render`, `heading.update`, `heading.remove`
- **Outputs**: `heading.created`, `heading.updated`, `heading.removed`, `heading.event`, `heading.error`

### [Paragraph](file:///Users/milos/Documents/workspace/nhiko/packages/ucas/paragraph/SUMMARY.md) (`@nhiko/uca-paragraph`)
- **ID**: `paragraph`
- **Scopes**: Pages (`./pages`, `./constants`, `./types`, `./schema`)
- **AIM**: Presentar un bloque de lectura fluida en Material Design 3 con texto visible
- **Catalogs**: `Css`, `Material`, `WebComponent`
- **Inputs**: `paragraph.render`, `paragraph.update`, `paragraph.remove`
- **Outputs**: `paragraph.created`, `paragraph.updated`, `paragraph.removed`, `paragraph.event`, `paragraph.error`

### [Action](file:///Users/milos/Documents/workspace/nhiko/packages/ucas/action/SUMMARY.md) (`@nhiko/uca-action`)
- **ID**: `action`
- **Scopes**: Pages (`./pages`, `./constants`, `./types`, `./schema`)
- **AIM**: Materializar un botón de acción en forma de píldora interactiva con Material Design 3
- **Catalogs**: `Css`, `Material`, `WebComponent`
- **Inputs**: `action.render`, `action.update`, `action.remove`
- **Outputs**: `action.created`, `action.updated`, `action.removed`, `action.event`, `action.error`

### [Explore](file:///Users/milos/Documents/workspace/nhiko/packages/ucas/explore/SUMMARY.md) (`@nhiko/uca-explore`)
- **ID**: `explore`
- **Scopes**: Pages (`./pages`, `./constants`, `./types`, `./schema`)
- **AIM**: Gestionar la vista de exploración (`#explore-card`) con aviso permanente de aplicación y el control exclusivo de la ventana flotante Document Picture-in-Picture (`DocumentPip`)
- **Catalogs**: `Card`, `Picture`, `Heading`, `Paragraph`, `Action`, `DocumentPip`
- **Inputs**: `explore.render`, `explore.update`, `card.created`, `picture.created`, `heading.created`, `paragraph.created`, `action.created`, `action.updated`, `action.event`, `document-pip.opened`, `document-pip.closed`, `document-pip.error`
- **Outputs**: `card.render`, `picture.render`, `heading.render`, `paragraph.render`, `action.render`, `action.update`, `document-pip.open`, `document-pip.update`, `explore.rendered`, `explore.pip-opened`, `explore.pip-closed`, `explore.event`
- **Invariants**: Pipeline de montaje inmune a condiciones de carrera con PiP (`!isMounted`), mensaje permanente de aplicación ("Esta es la página de la aplicación. Por favor, evita cerrarla.") y botón de acción de 2 estados estrictos ("Ventana flotante activa" deshabilitado frente a "Explorar" activo para reapertura reactiva). 1 Handler = 1 Pulso estricto, Zero Direct DOM y Single Return.

---

## 3. Catálogo de Decoradores Reactivos Oficiales de UCA Core

Exportados directamente desde `@christian-marino-alvarez/uca-core`:
- `@onDispositionChanged<T>(key)`: Cualquier mutación efectiva de valor (`current !== previous`).
- `@onDispositionEqual<T>(key, expectedValue)`: Igualdad estricta tras un cambio (`current === expectedValue`).
- `@onDispositionPresent<T>(key)`: Transición de nulo/indefinido/vacío a un valor presente.
- `@onDispositionAbsent<T>(key)`: Transición de valor presente a nulo/indefinido/vacío.
- `@onDispositionGreater(key, threshold)`: El valor numérico supera estrictamente el umbral (`current > threshold`).
- `@onDispositionLess(key, threshold)`: El valor numérico cae estrictamente por debajo del umbral (`current < threshold`).
- `@onDispositionBetween(key, min, max)`: El valor numérico entra en el intervalo `[min, max]`.
- `@onDispositionDown(key, targetFloor?)`: El valor numérico decrece respecto al anterior (`current < previous`), opcionalmente `<= targetFloor`.
- `@onDispositionUp(key, targetCeiling?)`: El valor numérico crece respecto al anterior (`current > previous`), opcionalmente `>= targetCeiling`.
