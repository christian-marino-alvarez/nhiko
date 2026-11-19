# Nhiko — Architecture & Contracts Master Summary (`SUMMARIES.md`)

This master catalog documents all Capabilities and UCAs present in the `@nhiko` workspace under `@christian-marino-alvarez/uca-core@0.1.4`.

---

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
- **AIM**: Encapsular exclusivamente la API nativa del navegador `SpeechRecognition` / `webkitSpeechRecognition`, emitiendo un `ReadableStream<SpeechRecognitionSegmentEvent>` canónico (algoritmo de Google) con rearmado continuo automático y soporte de `suspend` / `resume` sin cerrar el stream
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
- **AIM**: Encapsular la API de Document Picture-in-Picture (`documentPictureInPicture.requestWindow`) para abrir, actualizar y cerrar ventanas flotantes en el contexto de páginas de extensión, gestionando el ciclo de vida, estilos, favicon y renderizado de la ventana PiP con el isotipo oficial de Nhiko (bicolor navy/gold sobre squircle alabastro), diálogo del asistente con sincronización en tiempo real y auto-scroll de las locuciones reproducidas por Piper VITS (`#assistant-message-bubble`), estado de audio interactivo (`#status-text`: "Hablando..." / "Escuchando..."), y streaming reactivo de transcripción mediante pipeline Web Streams (`TransformStream` + `WritableStream`) con ventana deslizante dinámica de 2 líneas (arrancando en 1 línea, expandiéndose a 2 y auto-scrolleando al fondo vía `requestAnimationFrame` con backpressure para mantener visible la última locución activa en tiempo real)
- **Inputs**: `document-pip.open` (`handleOpen`), `document-pip.update` (`handleUpdate`), `document-pip.close` (`handleClose`)
- **Outputs**: `document-pip.opened`, `document-pip.updated`, `document-pip.closed`, `document-pip.error`

### [Piper](file:///Users/milos/Documents/workspace/nhiko/packages/capabilities/piper/SUMMARY.md) (`@nhiko/capability-piper`)
- **ID**: `piper`
- **Scopes**: Engine Offscreen (`./engine/offscreen`, `./constants`, `./types`, `./schema`, `./phrase-stream`)
- **AIM**: Sintetizar voz neural en tiempo real a 22.05 kHz mediante Piper VITS ONNX acelerado con WASM SIMD en Offscreen con arquitectura multi-idioma escalable (resolución dinámica de tokens de puntuación `resolveModelPunctuation` desde `config.phoneme_id_map`, adaptadores léxicos por locale `LocaleTextAdapter` para `es`, `en`, `fr`, `de` con restauración de tildes esdrújulas frecuentes como `micrófono`/`ático`/`teléfono` y limpieza de muletillas protegida por lookahead negativo Unicode `(?!\p{L})`, y hook modular `postProcessPhonemeIds`), escalas VITS alineadas con `nhiko-medium.onnx.json` (`0.46 / 1.03 / 0.58`; cortas `0.44 / 1.28 / 0.48`) + *pre-roll* mínimo de `45 ms`, segmentación prosódica menos fragmentada (`MIN_PHRASE_LENGTH_CHARS = 155`, `FIRST_PHRASE_CLAUSE_MIN_CHARS = 36`) y sellado terminal `.` en `flush()`, blindaje fonético castellano `applyAllophoneMap: true` + sinalefa homosilábica + refuerzo sin blank de vibrantes (`[92, 92, 0]`/`[30, 30, 0]`) y lateral tónica en grupo (`[24, 24, 0]`) mediante `SPANISH_CLUSTER_OBSTRUENT_IDS`, reciclaje del heap WASM cada 45 llamadas, cadena DSP barítono con compresión de picos (`highpass 62 Hz` / `warmBody 132 Hz +1.2 dB` / `deBox 355 Hz -1.2 dB` / `deScanner 1160 Hz -2.0 dB` / `deHarsh 3.35 kHz -0.5 dB` / `lowpass 7900 Hz` / `DynamicsCompressorNode` `-14 dB`, ratio `3:1`) más fade-in 6 ms y release 32 ms sin recorte de sílabas finales, finalización exacta por `onended` del último `AudioBufferSourceNode` sin polling, prefetch concurrente y *gapless scheduling* con telemetría y cero llamadas de red externas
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
- **Inputs**: `tabs.create` (`handleCreate`), `tabs.get` (`handleGet`), `tabs.get-current` (`handleGetCurrent`), `tabs.query` (`handleQuery`), `tabs.update` (`handleUpdate`), `tabs.remove` (`handleRemove`), `tabs.reload` (`handleReload`), `tabs.duplicate` (`handleDuplicate`), `tabs.highlight` (`handleHighlight`), `tabs.move` (`handleMove`), `tabs.go-back` (`handleGoBack`), `tabs.go-forward` (`handleGoForward`), `tabs.discard` (`handleDiscard`), `tabs.group` (`handleGroup`), `tabs.ungroup` (`handleUngroup`)
- **Outputs**: `tabs.created`, `tabs.got`, `tabs.current`, `tabs.queried`, `tabs.updated`, `tabs.removed`, `tabs.reloaded`, `tabs.duplicated`, `tabs.highlighted`, `tabs.moved`, `tabs.went-back`, `tabs.went-forward`, `tabs.discarded`, `tabs.grouped`, `tabs.ungrouped`, `tabs.error`, y eventos nativos de `chrome.tabs` (`tabs.on-created`, `tabs.on-updated`, `tabs.on-moved`, `tabs.on-activated`, `tabs.on-highlighted`, `tabs.on-detached`, `tabs.on-attached`, `tabs.on-removed`, `tabs.on-replaced`)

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
- **Tool Ownership**: OWNER único de las herramientas de interacción en página (`DEFAULT_DOM_TOOLS`: `click_element`, `fill_input`, `select_option`, `filter_page`, `inspect_page`), cada una con descriptor `{ name, description, inputSchema }` conforme a WebMCP / Chrome `LanguageModelTool` (`additionalProperties: false`) y ejecución de `assistant.call` con `{ name, args }` (preservando `tabId`, filtrando estrictamente pestañas `http(s)://` frente a `chrome-extension://` y pasando `args` JSON-serializables sin `undefined` a `chrome.scripting.executeScript`) bajo Single Return y 1 Handler = 1 Pulso.
- **Inputs**: `dom.click` (`handleClick`), `dom.fill` (`handleFill`), `dom.select` (`handleSelect`), `dom.filter` (`handleFilter`), `dom.inspect` (`handleInspect`), `dom.scroll` (`handleScroll`), `communication.changed` (interpreta `assistant.call` desde Session Storage estrictamente bajo demanda sin auto-inspección en `navigation.session` ni `MutationObserver`)
- **Outputs**: `dom.clicked`, `dom.filled`, `dom.selected`, `dom.filtered`, `dom.inspected`, `dom.scrolled`, `dom.actions` (`PageActionCatalog` con `specs?: string[]`, priorización espacial por viewport tras scroll y clics tolerantes a diacríticos/tabs/acordeones; emitido bajo demanda o tras `650 ms` en acciones DOM en misma URL), `dom.changed` (`{ url, title, tabId, timestamp, forms, links, images, context, source }` con `context` enriquecido con `specs`), `dom.error`, `communication.set`

### [Storage](file:///Users/milos/Documents/workspace/nhiko/packages/capabilities/storage/SUMMARY.md) (`@nhiko/capability-storage`)
- **ID**: `storage` / `engine-storage` (Engine) / `offscreen-storage` (Offscreen) / `page-storage` (Pages) / `shard-storage` (Shard)
- **Scopes**: Engine / Offscreen / Pages / Shard (`./engine`, `./engine/offscreen`, `./pages`, `./shard`, `./constants`, `./types`, `./schema`, `./facade`)
- **AIM**: Persistir y consultar datos en almacenamiento local con soporte reactivo y fachada unificada (`StorageFacade`), operando de forma transparente sobre `chrome.storage.local` en todos los contextos de Chrome MV3 (Service Worker, Offscreen, Pages, Shards) con fallback automático a `window.localStorage` o `Map` en memoria
- **Inputs**: `storage.get` (`handleGet`), `storage.set` (`handleSet`), `storage.remove` (`handleRemove`), `storage.clear` (`handleClear`)
- **Outputs**: `storage.got`, `storage.set-completed`, `storage.removed`, `storage.cleared`, `storage.changed`, `storage.error`
- **Facade API**: Métodos directos asíncronos (`storage.get`, `storage.set`, `storage.remove`, `storage.clear`, `storage.has`, `storage.onChanged`) y funciones standalone (`storageGet`, `storageSet`, `storageRemove`, `storageClear`, `storageHas`, `storageWatch`)

### [Summarizer](file:///Users/milos/Documents/workspace/nhiko/packages/capabilities/summarizer/SUMMARY.md) (`@nhiko/capability-summarizer`)
- **ID**: `summarizer`
- **Scopes**: Engine / Offscreen (`./engine`, `./engine/offscreen`, `./constants`, `./schema`, `./types`)
- **AIM**: Resumir el historial de diálogo de la sesión mediante Chrome Built-in AI `Summarizer` API (`globalThis.Summarizer` / `self.ai.summarizer`) con fallback extractivo limpio para preservar memoria compacta entre rotaciones de contexto
- **Inputs**: `summarizer.summarize` (`handleSummarize`), `summarizer.destroy` (`handleDestroy`)
- **Outputs**: `summarizer.summarized`, `summarizer.error`



---

## 2. UCAs Catalog (`packages/ucas/*`)

### [App UCA](file:///Users/milos/Documents/workspace/nhiko/packages/ucas/app/SUMMARY.md) (`@nhiko/uca-app`)
- **ID**: `nhiko` (Engine) / `NhikoPage` (Pages)
- **Scopes**: Engine / Pages (`./engine`, `./pages`, `./types`, `./schema`)
- **AIM**: Root orchestrator coordinating lifecycle, communications, and extension entry points
- **Catalogs**:
  - In Engine: `Browser`, `Communication`, `EngineRuntime`, `EngineNavigationUca`, `EnginePageInteractionUca`, `EngineUserDataUca`
  - In Pages: `Browser`, `Communication`, `PageMedia`, `PagesTelemetry`, `OnboardingUca`, `SetupUca`, `ExploreUca`, `PagesAssistantUca`
- **Reactions**:
  - In Engine: `browser.detected`, `browser.online`, `browser.offline`, `runtime.installed`, `runtime.icon.clicked`, `communication.changed`
  - In Pages: `browser.detected`, `browser.online`, `browser.offline`, `communication.set-completed`, `onboarding.rendered`, `onboarding.event`, `setup.rendered`, `setup.event`, `setup.request-mic`, `setup.select-device`, `explore.rendered`, `explore.pip-opened`, `explore.pip-closed`, `explore.event`, `media.status`, `media.devices`, `assistant.suitability`, `assistant.progress`, `assistant.available`, `assistant.ready`, `assistant.stream`, `assistant.spoken`, `assistant.error`, `speech-recognition.chunk`, `speech-recognition.error`
- **Emissions**:
  - In Engine: `browser.detect`, `runtime.open-page`, `communication.get`, `communication.set`
  - In Pages: `browser.detect`, `communication.set`, `onboarding.render`, `setup.render`, `setup.update`, `setup.mic-granted`, `setup.mic-denied`, `explore.render`, `explore.update`, `media.query`, `media.request`, `media.select-device`, `assistant.check-suitability`, `assistant.configure`, `assistant.download`, `assistant.prepare`, `assistant.think`
- **Decorators**: `@onDispositionChanged('online')` para sincronización en Engine/Page, `@onDispositionEqual('reason', 'install')` en Engine para apertura de página en instalación aislada de `handleInstalled`, y `@onDispositionEqual('step', 'explore')` en Page para persistir setup completado en `localStorage`, sincronizar la escucha activa (`assistant.listen`) hacia Session Storage vía `Communication`, y pulsar `explore.render`. Dominio exclusivo de `PageAppUca`: Punto único de verdad y orquestación centralizada de `PagesAssistantUca` y custodia de la máquina de estados (`buildStateMachine()`, `formatActionPrompt()`), desacoplando totalmente las vistas de presentación (`SetupUca`, `OnboardingUca`, `ExploreUca`) de la inferencia y ciclo de vida de IA, indicando en el paso 2 el micrófono predeterminado seleccionado y reaccionando oralmente mediante `cambio_microfono` a selecciones dinámicas en el dropdown interactivo.

### [Assistant UCA](file:///Users/milos/Documents/workspace/nhiko/packages/ucas/assistant/SUMMARY.md) (`@nhiko/uca-assistant`)
- **ID**: `assistant` (Engine / Pages) / `offscreen-assistant` (Offscreen)
- **Scopes**: Engine / Offscreen / Pages (`./engine`, `./engine/offscreen`, `./pages`, `./constants`, `./types`, `./schema`)
- **AIM**: Gestionar la conversación limpia y cercana del asistente cognitivo como tu compañero y asesor inmobiliario experto exclusivo en la compra y venta de pisos y viviendas, delegando todas las intenciones operativas (`action_intent`: `navigation`, `pageInteraction`, `userData` / RAG / informes) hacia `@nhiko/uca-actions` sin contaminar su KV-Cache con volcados de datos ni esquemas pesados de herramientas.
- **Statuses**: `downloaded`, `ready`, `speaking`, `thinking`, `waiting`, `typing`, `listening`
- **Catalogs**: `Communication` (`@nhiko/capability-communication/engine` / `engine/offscreen` / `pages`), `LlmUca` (`@nhiko/uca-llm/engine` / `engine/offscreen`), `EngineNavigationUca` (`@nhiko/uca-navigation/engine`), `PageInteractionUca` (`@nhiko/uca-page-interaction/engine` / `engine/offscreen`), `OffscreenHearingUca` (`@nhiko/uca-hearing/engine/offscreen` en Offscreen), `OffscreenVoiceUca` (`@nhiko/uca-voice/engine/offscreen` en Offscreen)
- **Inputs**: `assistant.configure`, `assistant.check-suitability`, `assistant.download`, `assistant.prepare`, `assistant.speak`, `assistant.think`, `assistant.wait`, `assistant.type`, `assistant.listen`, `assistant.append`, `llm.session-created`, `llm.streamed`, `llm.intent`, `llm.call`, `llm.quota`, `hearing.stream`, `voice.speaking`, `voice.spoken`, `voice.error`, `navigation.navigated`, `navigation.loaded`, `navigation.session`, `navigation.changed`, `dom.changed`, `actions.result` y reacciones al LLM o multiplexadas desde Session Storage (`communication.changed`). Emite `{ sessionId, speech, chat, state, timestamp }` (leyendo `payload.state ?? payload.stateTurn`, omitiendo `actions.intent` en `'speak'` y adjuntando `assistantOffer` + `[PESTAÑAS ABIERTAS]`); delega intenciones en `actions.intent`, solicita DOM bajo demanda vía `actions.get-dom`, cancela vía `actions.abort` ante barge-in, recibe resultados RAG/informes en `handleActionsResult` (`actions.result`) y cambios DOM resumidos en `handleDomChanged` ofreciendo navegación por voz para que el usuario decida entre opciones o pestañas (`think` con `ASSISTANT_FEEDBACK_JSON_SCHEMA` sin resetear `workflowStateMachine` a `'analize'`).
- **Outputs**: `assistant.suitability`, `assistant.progress`, `assistant.available`, `assistant.ready`, `assistant.stream`, `assistant.transcript`, `assistant.response` (con `speakText`, `status`, `call`), `assistant.call`, `assistant.downloaded`, `assistant.speaking`, `assistant.spoken`, `assistant.thinking`, `assistant.thought`, `assistant.waiting`, `assistant.typing`, `assistant.typed`, `assistant.listening`, `assistant.listened`, `assistant.error`, `hearing.start`, `hearing.stop`, `hearing.feed-stream`, `hearing.feed-spoken`, `llm.configure`, `llm.download`, `llm.stream`, `llm.create-session`, `llm.append`, `voice.setup`, `voice.stream`, `voice.speak`, `voice.stop`, `navigation.navigate`, `navigation.search`, `navigation.back`, `navigation.forward`, `navigation.reload`, `navigation.open`, `navigation.close`, `navigation.focus`, `navigation.get-history`, `communication.set`
- **Decorators**: Invariante Cero Variables de Clase, Single Return y 1 Handler = 1 Pulso estricto sin excepciones (100% estado en `disposition.aim.body`: `status`, `listenLanguage`, `listenContinuous`, `configuredVoiceLanguage`, `voiceSetupRequestId`, `configureRequestId`, `downloadRequestId`, `sessionRequestId`, `thinkRequestId`, `speakRequestId`, `appendRequestId`, `responseId`, `suitabilityCheckId`, `availableSyncId`, `hearingStartRequestId`, `hearingStreamId`, `llmStreamedId`, `systemInstruction`, `initialPrompts`, `interrupted`, `activeStreamAbortController`, `hasIntroduced`, `spokenTimestamp`, `lastVoiceError`, `lastError`, `availableResult`, `progressResult`, `navigationSession`, `pageActionCatalog`, `lastCall`, inicializado desde `DEFAULT_ASSISTANT_BODY` y actualizado estrictamente vía una única llamada `updateDisposition` por handler sin mezclar `updateDisposition` y `this.pulse`), sincronización instantánea de navegación hacia Session Storage vía `@onDispositionChanged('navigationSession')` en Engine, recepción unificada en Offscreen vía `@onStorageChanged('navigation.session')` limpiando `pageActionCatalog` al cambiar de URL `http(s)://` e inyección contextual en caliente (`LlmSignalType.APPEND` cuando la sesión está activa) al modelo Gemini Nano sin interrumpir la experiencia de usuario, transición explícita de `handleOffscreenLlmStreamed` a `status: 'thinking'` para mantener `assistant.speaking` acoplado al DAC físico (`handleVoiceSpeaking`) y garantizar el regreso reactivo a `'listening'` vía `handleVoiceSpoken`, precarga paralela de voz gobernada por `voiceSetupRequestId` (`@onDispositionChanged('voiceSetupRequestId')` -> `voice.setup`) evitando mutar `disposition` desde decoradores, preservación estricta de estados activos (`downloading`, `preparing`, `speaking`, `listening`, `thinking`) en `handleLlmStatus`, `@onDispositionEqual('interrupted', true)` para detener `voice.stop` y `llm.cancel` ante barge-in, y ramificación reactiva de streams (`hearingStreamId`, `llmStreamedId`) con 1 pulso por decorador.

### [Voice UCA](file:///Users/milos/Documents/workspace/nhiko/packages/ucas/voice/SUMMARY.md) (`@nhiko/uca-voice`)
- **ID**: `voice` (Pages) / `offscreen-voice` (Offscreen)
- **Scopes**: Engine Offscreen / Pages (`./engine/offscreen`, `./offscreen`, `./pages`, `./constants`, `./types`, `./schema`)
- **AIM**: Orquestador cognitivo de síntesis de voz que desacopla drivers de audio, priorizando el motor neuronal Piper VITS en WASM con modelo propio empaquetado de Nhiko (`nhiko.onnx`, 100% local, cero backend ni llamadas de red), con fallback automático a Web Speech restringido estrictamente a voces locales (`localOnly: true`) si Piper no está disponible
- **Catalogs**: `OffscreenPiper` (`@nhiko/capability-piper/engine/offscreen` en Offscreen), `OffscreenWebSpeech` (`@nhiko/capability-web-speech/engine/offscreen` en Offscreen), `PagesWebSpeech` (`@nhiko/capability-web-speech/pages` en Pages)
- **Inputs**: `voice.setup` (`handleSetup`), `voice.stream` (`handleStream`), `voice.speak` (`handleSpeak`), `voice.stop` (`handleStop`), `voice.pause` (`handlePause`), `voice.resume` (`handleResume`), `voice.check-suitability` (`handleCheckSuitability`), y reacciones a los drivers (`piper.ready`, `piper.speaking`, `piper.spoken`, `piper.stopped`, `piper.paused`, `piper.resumed`, `piper.suitability`, `piper.error`, `web-speech.setup-completed`, `web-speech.spoken`, `web-speech.stopped`, `web-speech.paused`, `web-speech.resumed`, `web-speech.suitability`, `web-speech.error`)
- **Outputs**: `voice.setup-completed`, `voice.speaking`, `voice.spoken`, `voice.stopped`, `voice.paused`, `voice.resumed`, `voice.suitability`, `voice.error`, y comandos hacia el driver activo (`piper.prepare`, `piper.stream`, `piper.speak`, `piper.stop`, `piper.pause`, `piper.resume`, `piper.check-suitability` / `web-speech.*`)
- **Decorators**: `@onDispositionEqual('driver', VoiceDriver.WEB_SPEECH)` para conmutar al respaldo Web Speech (con `localOnly: true`), `@onDispositionEqual('speaking', true)` para emitir `voice.speaking` (con reset estricto a `speaking: false, paused: false` en todos los handlers terminales: `spoken`, `stopped`, `error`), y `@onDispositionChanged` (`lastSpoken`, `lastStopped`, `lastDriverError`) para emitir `voice.spoken`, `voice.stopped` y `voice.error` respetando estrictamente el invariante 1 Handler = 1 Pulso y Single Return.

### [LLM UCA](file:///Users/milos/Documents/workspace/nhiko/packages/ucas/llm/SUMMARY.md) (`@nhiko/uca-llm`)
- **ID**: `llm` (Engine) / `offscreen-llm` (Offscreen)
- **Scopes**: Engine / Offscreen (`./engine`, `./engine/offscreen`, `./constants`, `./types`, `./schema`)
- **AIM**: Orquestar modelos de lenguaje locales (Prompt API, WASM/WebLLM) y remotos (Gemini, GPT, Claude) con streaming, tooling desacoplado asistido por StreamTransformer y mutación atómica sin variables de clase
- **Statuses**: `LlmStatus` enum (`not-available`, `available`, `downloading`, `ready`, `inferring`, `streaming`, `error`)
- **Drivers & Providers**: `LlmDriver` enum (`prompt-api`, `wasm`, `gemini`, `gpt`, `claude`), `LlmProvider` enum (`local`, `remote`)
- **Policies & Intents**: `LlmRoutingPolicy` enum (`auto`, `local-only`, `local-first`, `remote-only`), `LlmIntent` enum (`auto`, `fast`, `conversational`, `reasoning`, `tooling`, `private`)
- **Suitability**: Diagnóstico y verificación de hardware local (`score`, `isLocalFeasible`, `promptApiStatus`, `hasWebGpu`, `ramGb`, `freeStorageMb`, `recommendation`)
- **Catalogs**: `Communication`, `StreamTransformer`, `PromptApiUca`
- **Invariants**: Cero variables de clase (todo el estado de sesión y streaming vive en `LlmBody` / `disposition.aim.body`), Single Return per Method sin retornos tempranos, 1 Handler = 1 Pulso estricto (eliminando lecturas con `tee()` y múltiples pulsos concurrentes en `handleStreamTransformerTransformed`), y aislamiento de dominio (comunicación a Storage vía `communication.set`).
- **Inputs**: `llm.configure`, `llm.available`, `llm.download`, `llm.create-session` (con soporte `isolatedBridge: true`), `llm.infer` (despacha inferencias puntuales hacia `prompt-api.infer` con `useFreshClone: true`, `responseConstraint` y `omitResponseConstraintInput`), `llm.stream` (consume exclusivamente `ReadableStream` de entrada con chunks parciales/finales, encolando `pendingStreamPrompt` si la sesión aún se está creando/recreando para despacharlo en `prompt-api.session-created` sin perder el turno, abortando reactivamente streams previos y retornando a `READY` al completarse el stream nativo de `PromptApi`), `llm.append` (encola en `pendingAppends` cuando la sesión no está activa o está en `STREAMING`/`INFERRING` y drena vía `appendFlushId` -> `prompt-api.append` al pasar a `READY`), `llm.tool-result`, `llm.cancel` (aborta reader y pulsa `prompt-api.abort`), `llm.clear`, `llm.destroy`, y reacciones a `PromptApi` (`prompt-api.streamed`) y `StreamTransformer` (`stream-transformer.transformed` -> `streamedEventId` -> `llm.streamed`, `llm.call` y `llm.intent`)
- **Outputs**: `llm.status`, `llm.progress`, `llm.session-created`, `llm.response` (texto final), `llm.streamed` (ReadableStream transformado canalizado hacia Assistant sin emitir token por token en el bus UCA), `llm.stream-chunk` (chunks en tiempo real), `llm.call`, `llm.intent` (intención estructurada `{ proposito, intencion, context }`), `llm.tokens`, `llm.quota`, `llm.error`, `prompt-api.download`, `prompt-api.create-session`, `prompt-api.infer`, `prompt-api.stream`, `prompt-api.append`, `prompt-api.abort`, `communication.set`
- **Decorators**: `@onDispositionEqual('status', value)`, `@onDispositionChanged('sessionCreationId')`, `@onDispositionChanged('activeStreamExecutionId')`, `@onDispositionChanged('cancelExecutionId')`, `@onDispositionPresent` para `downloadProgress`, `lastResponse`, `activeStreamAccumulated`, `activeToolCall`, `tokenUsage`, `lastError`, y `@onDispositionChanged('status')` para persistencia en Session Storage

### [StreamTransformer Capability](file:///Users/milos/Documents/workspace/nhiko/packages/capabilities/stream-transformer/SUMMARY.md) (`@nhiko/capability-stream-transformer`)
- **ID**: `stream-transformer`
- **Scopes**: Engine (`./engine`, `./constants`, `./types`, `./schema`)
- **AIM**: Transformar streams de texto o JSON en objetos validados chunk por chunk mediante Zod, aislando llamadas a herramientas cuando el driver no posee calling nativo
- **Inputs**: `stream-transformer.transform` (con soporte `expectIntent?: boolean`)
- **Outputs**: `stream-transformer.transformed` (emite estrictamente 1 pulso con el `ReadableStream` continuo de deltas nativos directos, purga de CJK/Hangul espurios en `JsonDemux`, distinción entre `'JSON_COMPLETE'` y `'JSON_LOOP_ABORT'` al cortar anticipadamente tras `"chat"` con `expectIntent === false` o al cerrar `}`, y demultiplexación incremental `{ stream, speechStream, chatStream, actions, intent }` desde `navigation_intent`), `stream-transformer.error`

### [Hearing UCA](file:///Users/milos/Documents/workspace/nhiko/packages/ucas/hearing/SUMMARY.md) (`@nhiko/uca-hearing`)
- **ID**: `hearing` (Pages) / `offscreen-hearing` (Offscreen)
- **Scopes**: Engine Offscreen / Pages (`./engine/offscreen`, `./offscreen`, `./pages`, `./constants`, `./types`, `./schema`)
- **AIM**: Orquestador cognitivo de escucha activa (simétrico a `@nhiko/uca-voice`) que desacopla y coordina la detección acústica neuronal local (`@nhiko/capability-silero-vad` sobre WebRTC AEC3) con la API nativa `@nhiko/capability-speech-recognition`, gobernando la puerta Half-Duplex durante la locución TTS, el barge-in acústico determinista (~128–250 ms), el acumulador semántico de turnos y sellado dinámico acelerado (400–450 ms) para respuestas breves y confirmaciones tras fin de fonación física
- **Catalogs**: `OffscreenSileroVad` + `OffscreenSpeechRecognition` (en Offscreen), `PagesSileroVad` + `PagesSpeechRecognition` (en Pages)
- **Inputs**: `hearing.start` (`handleStart`), `hearing.stop` (`handleStop`), `hearing.abort` (`handleAbort`), `hearing.feed-stream` (`handleFeedStream`), `hearing.feed-spoken` (`handleFeedSpoken`), y reacciones a los hijos (`silero-vad.*`, `speech-recognition.*`)
- **Outputs**: `hearing.stream` (`ReadableStream<TranscriptDelta>` con `bargeIn: true` ante interrupción vocal), `hearing.started`, `hearing.stopped`, `hearing.error`, y comandos hacia `silero-vad.*` y `speech-recognition.*`


### [Prompt API UCA](file:///Users/milos/Documents/workspace/nhiko/packages/ucas/prompt-api/SUMMARY.md) (`@nhiko/uca-prompt-api`)
- **ID**: `prompt-api`
- **Scopes**: Engine / Offscreen / Pages (`./engine`, `./engine/offscreen`, `./pages`, `./constants`, `./types`, `./schema`)
- **AIM**: Orquestar el acceso a Chrome Built-in AI (Gemini Nano / LanguageModel) como UCA coordinando Service Worker y Offscreen íntegramente a través de `disposition` (`updateDisposition` + `@onDispositionChanged` + `@onStorageChanged` vía `Communication`), inyectando siempre `systemInstruction` como `{ role: 'system' }` en `initialPrompts` y cumpliendo estrictamente Cero Variables de Clase, Single Return y 1 Handler = 1 Pulso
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
  - **Regla estricta 1 Handler = 1 Pulso**: Cada handler emite estrictamente a lo sumo una señal reactiva sin encadenamientos secundarios.
  - **Cero manipulación directa del DOM (Zero Direct DOM)**: Toda interacción visual se delega en los UCAs de presentación y Capabilities correspondientes.

### [Navigation UCA](file:///Users/milos/Documents/workspace/nhiko/packages/ucas/navigation/SUMMARY.md) (`@nhiko/uca-navigation`)
- **ID**: `navigation` / `engine-navigation` (Engine) / `offscreen-navigation` (Offscreen) / `pages-navigation` (Pages)
- **Scopes**: Engine / Offscreen / Pages (`./engine`, `./engine/offscreen`, `./pages`, `./constants`, `./types`, `./schema`)
- **AIM**: Ejecutor determinista puro del dominio de navegación web multi-pestaña (1 o N pestañas) y custodio del objeto de sesión de navegación (`NavigationSession` con `status`: `'idle' | 'onsearch' | 'onpage'`, `tabId`, `windowId`, `url`, `title`, `domSessionId`, `openTabs?: NavigationTabSummary[]`, `history: [{ url, title, timestamp }]`, `workingTabId`, persistido en `'nhiko:navigation:session'`), permitiendo abrir pestañas secundarias de comparación (`active: false`) sin secuestrar la pestaña activa, enfocar por coincidencia sin diacríticos sin recargar URL ni omitir `navigation.changed`, y validar intenciones puras sin exigir `intencion` legacy.
- **Catalogs**: `EngineTabs`, `EngineWindows`, `Communication`, `EngineStorage` (Engine) / `Communication` (Offscreen)
- **Inputs**: `navigation.navigate`, `navigation.search`, `navigation.back`, `navigation.forward`, `navigation.reload`, `navigation.open`, `navigation.close`, `navigation.focus`, `navigation.duplicate`, `navigation.move`, `navigation.group`, `navigation.ungroup`, `navigation.discard`, `navigation.get-session`, `navigation.get-tabs`, `navigation.get-windows`, `navigation.get-history`, `navigation.clear-history`, `navigation.call`, `communication.changed` (`actions.call`, `navigation.call`, `assistant.call`)
- **Outputs**: `navigation.changed` (`{ url, title, timestamp, tabId, windowId, status: 'complete' }`), `navigation.session`, `navigation.tabs`, `navigation.history`, `navigation.history-cleared`, `navigation.opened`, `navigation.closed`, `navigation.focused`, `navigation.reloaded`, `navigation.recorded`, `navigation.error`

### [PageInteraction UCA](file:///Users/milos/Documents/workspace/nhiko/packages/ucas/page-interaction/SUMMARY.md) (`@nhiko/uca-page-interaction`)
- **ID**: `page-interaction` / `engine-page-interaction` (Engine) / `offscreen-page-interaction` (Offscreen) / `pages-page-interaction` (Pages)
- **Scopes**: Engine / Offscreen / Pages (`./engine`, `./engine/offscreen`, `./pages`, `./constants`, `./types`, `./schema`)
- **AIM**: Orquestar la interacción activa con el DOM de la página web cargada (`click_element`, `fill_input`, `select_option`, `filter_page`, `scroll_page`, `inspect_page`), gobernando a `@nhiko/capability-dom` como capability terminal pura y exponiendo `DEFAULT_PAGE_INTERACTION_TOOLS` hacia `@nhiko/uca-actions`.
- **Catalogs**: `Communication`, `Dom`
- **Inputs**: `page-interaction.click`, `page-interaction.fill`, `page-interaction.select`, `page-interaction.filter`, `page-interaction.scroll`, `page-interaction.inspect`, `page-interaction.call`, `communication.changed` (`actions.call`, `page-interaction.call`, `assistant.call`), `dom.actions`, `dom.clicked`, `dom.filled`, `dom.selected`, `dom.filtered`, `dom.scrolled`, `dom.error`
- **Outputs**: `page-interaction.catalog`, `page-interaction.result`, `page-interaction.error`, `dom.click`, `dom.fill`, `dom.select`, `dom.filter`, `dom.scroll`, `dom.inspect`, `communication.set`

### [UserData UCA](file:///Users/milos/Documents/workspace/nhiko/packages/ucas/user-data/SUMMARY.md) (`@nhiko/uca-user-data`)
- **ID**: `user-data` / `engine-user-data` (Engine) / `offscreen-user-data` (Offscreen) / `pages-user-data` (Pages)
- **Scopes**: Engine / Offscreen / Pages (`./engine`, `./engine/offscreen`, `./pages`, `./constants`, `./types`, `./schema`)
- **AIM**: Recolectar, estructurar en `chrome.storage.local` (`unlimitedStorage`) y consultar en modo RAG determinista (`< 1 ms`, `0 ms` GPU) los datos inmobiliarios del usuario (**pisos**, **citas**, **requisitos**, **páginas favoritas**) y la **base de conocimiento técnico, tasación, hipotecas, Euríbor, macroeconomía y fuentes oficiales** (`nhiko:user-data:advisor-knowledge`).
- **Catalogs**: `Communication`, `Storage`
- **Inputs**: `user-data.save-requirements`, `user-data.get-requirements`, `user-data.save-property`, `user-data.ingest-listings`, `user-data.query-properties`, `user-data.save-appointment`, `user-data.query-appointments`, `user-data.save-favorite-page`, `user-data.query-favorite-pages`, `user-data.build-report`, `user-data.query-advisor-knowledge`, `user-data.save-advisor-knowledge`, `user-data.call`, `communication.changed`
- **Outputs**: `user-data.result`, `user-data.snapshot`, `user-data.error`, `communication.set`

### [Actions UCA](file:///Users/milos/Documents/workspace/nhiko/packages/ucas/actions/SUMMARY.md) (`@nhiko/uca-actions`)
- **ID**: `actions` / `engine-actions` (Engine) / `offscreen-actions` (Offscreen) / `pages-actions` (Pages)
- **Scopes**: Engine / Offscreen / Pages (`./engine`, `./engine/offscreen`, `./pages`, `./constants`, `./types`, `./schema`)
- **AIM**: Recibir las intenciones estructuradas de `@nhiko/uca-assistant` (`actions.intent` / `action_intent` con `workflowState` y `assistantOffer`) y planificar/ejecutar mediante un único LLM técnico sin estado (`isolatedBridge: true`, `useFreshClone: true`) los tres dominios de herramientas (`navigation` con soporte real de N pestañas y cambio de foco inteligente, `pageInteraction` con inyección selectiva de `tabId` y resolución de elecciones tras ofertas por voz, y `userData` bloqueando guardados no solicitados explícitamente mediante `USER_EXPLICIT_SAVE_REGEX`), resumir contextos DOM incluyendo `specs` técnicos (`OffscreenSummarizer`), ingerir automáticamente anuncios visibles (`0 ms` GPU) y devolver resultados RAG/informes (`actions.result`).
- **Catalogs (Offscreen)**: `Communication`, `OffscreenLlmUca`, `OffscreenSummarizer`, `OffscreenUserDataUca`
- **Inputs**: `actions.intent`, `actions.abort`, `actions.get-dom`, `communication.changed`, `llm.session-created`, `llm.response`, `llm.error`, `summarizer.summarized`, `summarizer.error`, `user-data.result`, `user-data.snapshot`
- **Outputs**: `actions.call`, `actions.result`, `actions.error`, `user-data.call`, `user-data.ingest-listings`, `llm.create-session`, `llm.infer`, `llm.cancel`, `summarizer.summarize`, `communication.set`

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
