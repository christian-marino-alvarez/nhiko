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
- **Inputs**: `communication.set` (`handleSet`, con soporte para `value?: unknown` o `stream?: ReadableStream` drenado y persistido con throttling hacia session storage), `communication.get` (`handleGet`)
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
- **M3 Styling**: Estilo Material Design 3 de botones con distinción visual estricta: `button[id]:not(:disabled)` activo (`#14213D`, sombra, hover) frente a `button[id]:disabled` (`rgba(20, 33, 61, 0.12)`, texto atenuado `0.38`, sin sombra, `cursor: not-allowed`, `pointer-events: none`).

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
- **AIM**: Encapsular la API de Document Picture-in-Picture (`documentPictureInPicture.requestWindow`) para abrir, actualizar y cerrar ventanas flotantes en el contexto de páginas de extensión, gestionando el ciclo de vida, estilos, favicon y renderizado de la ventana PiP con el isotipo oficial de Nhiko (bicolor navy/gold sobre squircle alabastro), diálogo del asistente y streaming reactivo de transcripción mediante pipeline Web Streams (`TransformStream` + `WritableStream`) con ventana deslizante dinámica de 2 líneas (arrancando en 1 línea, expandiéndose a 2 y auto-scrolleando al fondo vía `requestAnimationFrame` con backpressure para mantener visible la última locución activa en tiempo real)
- **Inputs**: `document-pip.open` (`handleOpen`), `document-pip.update` (`handleUpdate`), `document-pip.close` (`handleClose`)
- **Outputs**: `document-pip.opened`, `document-pip.updated`, `document-pip.closed`, `document-pip.error`

### [Piper](file:///Users/milos/Documents/workspace/nhiko/packages/capabilities/piper/SUMMARY.md) (`@nhiko/capability-piper`)
- **ID**: `piper`
- **Scopes**: Engine Offscreen (`./engine/offscreen`, `./constants`, `./types`, `./schema`, `./phrase-stream`)
- **AIM**: Sintetizar voz neural en tiempo real a 22.05 kHz mediante Piper VITS ONNX acelerado con WASM SIMD en Offscreen con arquitectura multi-idioma escalable (resolución dinámica de tokens de puntuación `resolveModelPunctuation` desde `config.phoneme_id_map`, adaptadores léxicos por locale `LocaleTextAdapter` para `es`, `en`, `fr`, `de`, blindaje de signos ortográficos en `sanitizeForSpeech`, restauración prosódica algorítmica de esdrújulas compuestas neoclásicas `restoreNeoclassicalProparoxytones` en `es` y hook modular `postProcessPhonemeIds` en `NeuralVoiceDescriptor`), alineación fonotáctica del ataque complejo (Complex Onset Stress Alignment en `sanitizeSpanishPhonemeIds` reordenando `[C1, C2, ˈ] -> [ˈ, C1, C2]` para grupos oclusiva/labiodental + líquida `/kɾ, pɾ, tɾ, bɾ, dɾ, gɾ, fɾ, kl, pl, bl, gl, fl/` erradicando la lenición a "dro" en palabras como "micrófono", "electrónico", etc.), puente prosódico por coma nativa para aperturas cortas de 1–3 palabras `< 42` IDs + escalas adaptativas `[0.44, 1.30, 0.36]` y *pre-roll* mínimo de `50 ms` para locuciones breves aisladas, segmentación prosódica adaptativa en streaming (prioridad a fin de oración `.!?\n`, última pausa sintáctica `[,;:—–]`, protección de sintagmas indivisibles y watchdog de seguridad a 240 caracteres con coma prosódica continuativa), blindaje fonético castellano `applyAllophoneMap: true` + sinalefa homosilábica en `nhiko-medium.onnx` (300 épocas / 14.400 pasos, registro barítono $F_0 = 75\text{--}135\text{ Hz}$), reciclaje preventivo del heap WASM cada 45 llamadas evitando `Aborted()` y caídas a WebSpeech, cadena DSP barítono sedosa de 6 etapas `highpass 62 Hz` / `warmBody 132 Hz +1.2 dB` / `deBox 355 Hz -1.4 dB` / `deHarsh 3.15 kHz -2.4 dB` / `airShelf 5.4 kHz +0.9 dB` / `lowpass 9.8 kHz` más recorte adaptativo de DC offset residual (`< 0.005`), fade-in Hann de 6 ms en el ataque y desvanecimiento respiratorio (release) cosenoidal de 32 ms eliminando por completo el ringing y calambre del vocoder HiFi-GAN en EOS, prefetch concurrente real y reproducción continua sin huecos (*gapless scheduling* mediante `AudioContext.currentTime` sin necesidad de `AudioWorklet`) con telemetría de 3 métricas críticas (`firstChunkToSpeechMs`, `interSegmentGapsMs`, `interruptionLatencyMs`) y entrada de streaming mediante canalización Web Streams (`TransformStream` + `WritableStream`) con contrapresión nativa sin llamadas de red externas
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
- **AIM**: Gestionar las pestañas del navegador, navegación web, foco de pestañas/ventanas, apertura de ventanas, consulta de pestañas abiertas, capturas visuales de pantalla y extracción de DOM accesible
- **Inputs**: `tabs.open` (`handleOpen`), `tabs.navigate` (`handleNavigate`), `tabs.get-current` (`handleGetCurrent`), `tabs.go-back` (`handleGoBack`), `tabs.go-forward` (`handleGoForward`), `tabs.reload` (`handleReload`), `tabs.close` (`handleClose`), `tabs.capture` (`handleCapture`), `tabs.extract-dom` (`handleExtractDom`), `tabs.scroll` (`handleScroll`), `tabs.focus` (`handleFocus`, trayendo pestaña y ventana al primer plano del SO por ID, query o URL), `tabs.open-window` (`handleOpenWindow`), `tabs.query` (`handleQuery`), `tabs.query-windows` (`handleQueryWindows`)
- **Outputs**: `tabs.opened`, `tabs.navigated`, `tabs.current`, `tabs.updated`, `tabs.closed`, `tabs.captured`, `tabs.dom-extracted`, `tabs.scrolled`, `tabs.focused`, `tabs.window-opened`, `tabs.queried`, `tabs.windows-queried`, `tabs.error`

### [Dom](file:///Users/milos/Documents/workspace/nhiko/packages/capabilities/dom/SUMMARY.md) (`@nhiko/capability-dom`)
- **ID**: `dom` / `engine-dom` (Engine) / `offscreen-dom` (Offscreen) / `pages-dom` (Pages) / `shard-dom` (Shard)
- **Scopes**: Engine / Offscreen / Pages / Shard (`./engine`, `./engine/offscreen`, `./pages`, `./shard`, `./constants`, `./types`, `./schema`)
- **AIM**: Proporcionar la capacidad de interactuar directamente con los elementos y contenido del DOM de la página web activa (clic, rellenar inputs, seleccionar opciones, filtrar e inspeccionar) tanto mediante scripts inyectados desde Engine como directamente desde el Content Script (ShardDom) con MutationObserver e indexación reactiva
- **Tool Ownership**: OWNER único de las herramientas de interacción en página (`click_element`, `fill_input`, `select_option`, `filter_page`, `inspect_page`), exportando `getDomTools` y `formatDomToolsForPrompt` para que `AssistantUca` las inyecte en `systemPrompt`.
- **Inputs**: `dom.click` (`handleClick`), `dom.fill` (`handleFill`), `dom.select` (`handleSelect`), `dom.filter` (`handleFilter`), `dom.inspect` (`handleInspect`), `dom.scroll` (`handleScroll`), `communication.changed` (interpreta `assistant.call` desde Session Storage y reacciona a `navigation.session` para auto-inspeccionar páginas cargadas)
- **Outputs**: `dom.clicked`, `dom.filled`, `dom.selected`, `dom.filtered`, `dom.inspected`, `dom.scrolled`, `dom.actions` (catálogo estructurado de acciones disponibles en la página activa: `clickable`, `fillable`, `filters`, `listings`, `actions`), `dom.error`, `communication.set` (sincroniza `dom.actions` y snapshots a Session Storage)


---

## 2. UCAs Catalog (`packages/ucas/*`)

### [App UCA](file:///Users/milos/Documents/workspace/nhiko/packages/ucas/app/SUMMARY.md) (`@nhiko/uca-app`)
- **ID**: `nhiko` (Engine) / `NhikoPage` (Pages)
- **Scopes**: Engine / Pages (`./engine`, `./pages`, `./types`, `./schema`)
- **AIM**: Root orchestrator coordinating lifecycle, communications, and extension entry points
- **Catalogs**:
  - In Engine: `Browser`, `Communication`, `EngineRuntime`, `EngineNavigationUca`
  - In Pages: `Browser`, `Communication`, `PageMedia`, `PagesTelemetry`, `OnboardingUca`, `SetupUca`, `ExploreUca`, `PagesAssistantUca`
- **Reactions**:
  - In Engine: `browser.detected`, `browser.online`, `browser.offline`, `runtime.installed`, `runtime.icon.clicked`, `communication.changed` (recibiendo `assistant.call` desde Offscreen vía Session Storage y despachándolo a `EngineNavigationUca`)
  - In Pages: `browser.detected`, `browser.online`, `browser.offline`, `communication.set-completed`, `onboarding.rendered`, `onboarding.event`, `setup.rendered`, `setup.event`, `setup.request-mic`, `setup.select-device`, `explore.rendered`, `explore.pip-opened`, `explore.pip-closed`, `explore.event`, `media.status`, `media.devices`, `assistant.suitability`, `assistant.progress`, `assistant.available`, `assistant.ready`, `assistant.stream`, `assistant.spoken`, `assistant.error`
- **Emissions**:
  - In Engine: `browser.detect`, `runtime.open-page`, `communication.get`, `communication.set`
  - In Pages: `browser.detect`, `communication.set`, `onboarding.render`, `setup.render`, `setup.update`, `setup.mic-granted`, `setup.mic-denied`, `explore.render`, `explore.update`, `media.query`, `media.request`, `media.select-device`, `assistant.check-suitability`, `assistant.configure`, `assistant.download`, `assistant.prepare`, `assistant.think`
- **Decorators**: `@onDispositionChanged('online')` para sincronización en Engine/Page, `@onDispositionEqual('reason', 'install')` en Engine para apertura de página en instalación aislada de `handleInstalled`, y `@onDispositionEqual('step', 'explore')` en Page para persistir setup completado en `localStorage`, sincronizar la escucha activa (`assistant.listen`) y modo de exploración (`navigation.exploring`) hacia Session Storage vía `Communication`, y pulsar `explore.render`. Dominio exclusivo de `PageAppUca`: Punto único de verdad y orquestación centralizada de `PagesAssistantUca` y custodia de la máquina de estados (`buildStateMachine()`, `formatActionPrompt()`), desacoplando totalmente las vistas de presentación (`SetupUca`, `OnboardingUca`, `ExploreUca`) de la inferencia y ciclo de vida de IA.

### [Assistant UCA](file:///Users/milos/Documents/workspace/nhiko/packages/ucas/assistant/SUMMARY.md) (`@nhiko/uca-assistant`)
- **ID**: `assistant` (Engine / Pages) / `offscreen-assistant` (Offscreen)
- **Scopes**: Engine / Offscreen / Pages (`./engine`, `./engine/offscreen`, `./pages`, `./constants`, `./types`, `./schema`)
- **AIM**: Gestionar las acciones, habla, navegación y pensamiento del asistente cognitivo desacoplando la inferencia en dos capabilities cognitivas dedicadas en Offscreen: Brain (Sistema 2 deliberativo, herramientas WebMCP, JSON Schema) y Reflex (Sistema 1 acuses inmediatos, < 300 ms TTFA), coordinados mediante estimación agnóstica de peso de prompt (`calculatePromptWeight`) y puente acústico de turno (Turn Bridging)
- **Statuses**: `downloaded`, `ready`, `speaking`, `thinking`, `waiting`, `typing`, `navigating`, `listening`
- **Catalogs**: `Communication` (`@nhiko/capability-communication/engine` / `engine/offscreen` / `pages`), `OffscreenBrainUca` (`@nhiko/uca-brain/engine/offscreen` en Offscreen), `OffscreenReflexUca` (`@nhiko/uca-reflex/engine/offscreen` en Offscreen), `NavigationUca` (`@nhiko/uca-navigation/engine`), `Dom` (`@nhiko/capability-dom/engine` / `engine/offscreen`), `OffscreenHearingUca` (`@nhiko/uca-hearing/engine/offscreen` en Offscreen), `OffscreenVoiceUca` (`@nhiko/uca-voice/engine/offscreen` en Offscreen)
- **Inputs**: `assistant.configure`, `assistant.check-suitability`, `assistant.download`, `assistant.prepare`, `assistant.speak`, `assistant.think`, `assistant.wait`, `assistant.type`, `assistant.navigate`, `assistant.listen`, `assistant.append`, `brain.*`, `reflex.*`, `hearing.stream`, `voice.spoken`, `voice.error`, `navigation.navigated`, `navigation.loaded`, `navigation.snapshot-result`, `dom.actions`
- **Outputs**: `assistant.suitability`, `assistant.progress`, `assistant.available`, `assistant.ready`, `assistant.stream`, `assistant.transcript`, `assistant.response`, `assistant.call`, `assistant.downloaded`, `assistant.speaking`, `assistant.spoken`, `assistant.thinking`, `assistant.thought`, `assistant.waiting`, `assistant.typing`, `assistant.typed`, `assistant.navigating`, `assistant.navigated`, `assistant.listening`, `assistant.listened`, `assistant.error`, `navigation.navigate`, `navigation.search`, `navigation.snapshot`, `hearing.start`, `hearing.stop`, `hearing.feed-stream`, `hearing.feed-spoken`, `brain.prepare`, `brain.download`, `brain.infer`, `brain.stream`, `brain.append`, `reflex.prepare`, `reflex.request`, `voice.setup`, `voice.stream`, `voice.speak`, `voice.stop`, `communication.set`

### [Reflex UCA](file:///Users/milos/Documents/workspace/nhiko/packages/ucas/reflex/SUMMARY.md) (`@nhiko/uca-reflex`)
- **ID**: `reflex`
- **Scopes**: Offscreen (`./engine/offscreen`, `./constants`, `./types`, `./schema`)
- **AIM**: Generar acuses de recibo conversacionales inmediatos y respuestas reflejas (Sistema 1, de 6 a 10 palabras) despojadas de clichés corporativos para puenteo acústico sin latencia, inervando OffscreenLlmUca con sesión aislada (`sessionId: 'reflex'`) y extracción agnóstica de intención situacional (`extractSemanticIntent`) sin órdenes de botones ni alucinaciones fácticas para cualquier iteración
- **Catalogs**: `OffscreenLlmUca` (`@nhiko/uca-llm/engine/offscreen`)
- **Inputs**: `reflex.prepare`, `reflex.request`, `reflex.stream`, `llm.session-created`, `llm.response`, `llm.streamed`, `llm.error`
- **Outputs**: `reflex.ready`, `reflex.streamed`, `reflex.completed`, `reflex.error`, `llm.create-session`, `llm.infer`, `llm.stream`

### [Brain UCA](file:///Users/milos/Documents/workspace/nhiko/packages/ucas/brain/SUMMARY.md) (`@nhiko/uca-brain`)
- **ID**: `brain`
- **Scopes**: Offscreen (`./engine/offscreen`, `./constants`, `./types`, `./schema`)
- **AIM**: Orquestar el razonamiento profundo, comprensión semántica, herramientas WebMCP, estado de navegación y salida estructurada JSON Schema (Sistema 2 deliberativo) inervando OffscreenLlmUca con sesión aislada (`sessionId: 'brain'`), soporte de `force?: boolean` en `brain.prepare` para purga de KV cache, y continuidad semántica (`adaptPromptForContinuity`), resolviendo el input en una frase asertiva y directa de máximo 8 a 10 palabras en 2ª persona imperativa directa ("Pulsa...", "Elige...") con prosodia conclusiva (.) sin preguntas abiertas, sin infinitivos y sin muletillas afirmativas
- **Catalogs**: `OffscreenLlmUca` (`@nhiko/uca-llm/engine/offscreen`)
- **Inputs**: `brain.prepare`, `brain.download`, `brain.infer`, `brain.stream`, `brain.append`, `llm.session-created`, `llm.progress`, `llm.status`, `llm.response`, `llm.streamed`, `llm.call`, `llm.error`
- **Outputs**: `brain.ready`, `brain.progress`, `brain.downloaded`, `brain.streamed`, `brain.response`, `brain.call`, `brain.error`, `llm.download`, `llm.create-session`, `llm.stream`, `llm.infer`
- **Decorators**: Invariante Cero Variables de Clase y Estado Centralizado en Disposition (100% estado en `disposition.aim.body`: `status`, `listenLanguage`, `listenContinuous`, `configuredVoiceLanguage`, `systemInstruction`, `initialPrompts`, `interrupted`, `activeStreamAbortController`, `hasIntroduced`, `spokenTimestamp`, `lastVoiceError`, `lastError`, `availableResult`, `progressResult`, `navigatedResult`, `lastInjectedTabsSummary` inicializado desde `DEFAULT_ASSISTANT_BODY` y actualizado estrictamente vía `updateDisposition`; sin variables de instancia ni cálculos locales de fallback en handlers operacionales), guarda de deduplicación y precarga paralela `configuredVoiceLanguage` en `OffscreenAssistantUca` que inicia la síntesis de voz en segundo plano durante `status: 'preparing'` y previene reconfiguraciones e invocaciones redundantes a `voice.setup` y `piper.prepare` tras cada turno conversacional, regla estricta 1 Handler = 1 Pulso / Cero pulsos directos vía decoradores causales en todas las reacciones (`handleLlmCall` emite estrictamente 1 pulso `assistant.call`, eliminando la redundancia de `assistant.response`; `handleLlmError` actualiza `lastError` delegando en `@onDispositionChanged('lastError')` para emitir `assistant.error`; `handleLlmStatus` y `handleLlmProgress` mutan `availableResult` y `progressResult` delegando en decoradores `@onDispositionPresent` y `@onDispositionChanged`; `handleNavigationNavigated` y `handleNavigationLoaded` delegan en `@onDispositionEqual('status', 'navigating')` y `@onDispositionPresent('navigatedResult')` sin pulsos duplicados; y `onStatusReady`/`onStatusReadySync` desacoplados en métodos uní-pulso, habiendo eliminado el pulso no consumido de `assistant.status` en `@onDispositionChanged('status')` para evitar dobles emisiones simultáneas hacia Session Storage), `@onDispositionChanged('lastInjectedTabsSummary')` inyectando dinámicamente el resumen de pestañas abiertas al LLM vía append reactivo (`llm.stream`), `@onStorageChanged(SignalType.<EVENT>)` sobre cada handler de Session Storage para filtrar y desenvolver payloads tipados de forma declarativa e independiente (incluyendo `assistant.speak` enlazado al lector de payload directo en `handleSpeak`), `@onDispositionEqual('interrupted', true)` para detener reactiva e idempotentemente la síntesis de voz en Voice UCA (`voice.stop`) ante interrupciones o barge-in capturados en vivo por `bargeInInspector` sobre el stream de Hearing UCA y desacoplado de `interruptAssistantSpeech` (el cual solo muta disposition), `@onDispositionEqual('status', value)` para emitir la salida correspondiente de cada estado (1 Handler = 1 Pulso), `@onDispositionEqual('status', 'listening')` para reanudar escucha (`hearing.feed-spoken` con `isSpeaking: false`), `@onDispositionChanged('spokenTimestamp')` y `@onDispositionChanged('lastVoiceError')` para sincronizar `assistant.spoken` hacia Session Storage con 0 pulsos en `handleVoiceSpoken` / `handleVoiceError`, custodia innata de esquemas cognitivos ontológicos puros (`rulesSchema`, `sessionSchema`, `navigationSessionSchema` con `tabId`, `windowId`, `managedWindows`, `openTabs` y `geolocation`, `assistantResponseSchema` con `speech` en primer lugar para streaming a Piper, `chat` visual cálido y conciso de 1–2 líneas sin informes burocráticos y `actions` WebMCP delegadas al catálogo de `NavigationUca` incluyendo `get_tabs` y `get_windows`) sin determinismos ni listas negativas de palabras, directivas compiladas dinámicamente (`compileSystemPrompt` consumiendo directamente las herramientas de las que Navigation es el único OWNER vía `getNavigationTools` y `formatNavigationToolsForPrompt` sin duplicación en `rules.tools`, preservando contrato estricto de respuesta JSON estructurada y cabeceras idiomáticas localizadas sin mezclas de idioma, `resolveInitialPrompts` Few-Shot en `initialPrompts` neutralizados sin sesgo geográfico prematuro ni portales fijos con soporte de foco de pestañas, `resolveContextualSystemInstruction` gobernado mediante esquemas ontológicos (`contextualRulesSchema`, `navigationGeolocationSchema`, `conversationalStateSchema`, `navigationWindowInfoSchema`, `navigationOpenTabSchema`) que extraen sus directivas dinámicas estrictamente desde `.describe()` (`.description`) sin cadenas de texto procedurales hardcodeadas, integrando la geolocalización, ventanas (`managedWindows`) y pestañas abiertas (`openTabs`) de `navigationSession` sin forzarla en saludos y propagando el estado `hasIntroduced: true` para prohibir explícitamente al modelo repetir saludos en turnos sucesivos y filtro léxico anti-greeting en streaming para evitar contagio de saludos en SLMs locales, con parámetros de muestreo calibrados `temperature: 0.62` / `topK: 30`, `formatSessionContext` con sliding window, IDs de ventana/pestaña, pestañas abiertas `openTabs`, ventanas `managedWindows` y ubicación geográfica para preservar KV-cache y rendimiento) con tono profundamente humano de compañero cercano y cómplice que ya conoce a la persona (despojado de coletillas y fórmulas comerciales, sobrio, cálido, con vocabulario sensorial y centrado en la realidad vital del usuario), y reconocedor semántico de intenciones de parada (`isStopIntent`) con soporte para negaciones continuadas ("no no no para", "para ya") y confirmación refleja humana sin latencia de LLM.

### [Navigation UCA](file:///Users/milos/Documents/workspace/nhiko/packages/ucas/navigation/SUMMARY.md) (`@nhiko/uca-navigation`)
- **ID**: `navigation` (Engine) / `offscreen-navigation` (Offscreen) / `pages-navigation` (Pages)
- **Scopes**: Engine / Offscreen / Pages (`./engine`, `./engine/offscreen`, `./pages`, `./constants`, `./types`, `./schema`)
- **AIM**: Gestionar de forma determinista y 100% reactiva la sesión de navegación web, ventanas múltiples, descubrimiento de pestañas abiertas al arrancar y control de pestañas en respuesta a AssistantUca, sincronizando el contexto activo mediante NavigationSession
- **Tool Ownership & Canonical Actions Catalog**: NavigationUca es el OWNER único de las herramientas y capacidades operativas web (`DEFAULT_NAVIGATION_TOOLS`, `NavigationToolDefinition`), exportando `getNavigationTools`, `formatNavigationToolsForPrompt` y `DEFAULT_NAVIGATION_ACTIONS` bajo el contrato `{ tool, url, parametros, context, intention, proposito }` para ser consumido e inyectado en el `systemPrompt` de `AssistantUca` (incluyendo `navigate`, `search`, `snapshot`, `scroll`, `back`, `reload`, `focus`, `open_window`, `close_tab`, `close_tabs`, `get_tabs`, `get_windows`, `filter_properties`)
- **Statuses**: `idle`, `navigating`, `loading`, `ready`, `error`
- **Catalogs**: `EngineTabs` (`@nhiko/capability-tabs/engine`), `Communication` (`@nhiko/capability-communication/engine`)
- **Inputs**: `navigation.navigate` (`handleNavigate`), `navigation.get-current` (`handleGetCurrent`), `navigation.back` (`handleBack`), `navigation.next` (`handleNext`), `navigation.search` (`handleSearch`), `navigation.open` (`handleOpen`), `navigation.close` (`handleClose`), `navigation.snapshot` (`handleSnapshot`), `navigation.reload` (`handleReload`), `navigation.scroll` (`handleScroll`), `navigation.focus` (`handleFocus`, enfocando por tabId, windowId o resolviendo inteligentemente por query o url), `navigation.open-window` (`handleOpenWindow`), `navigation.get-tabs` (`handleGetTabs`), `navigation.get-windows` (`handleGetWindows`), `navigation.exploring` (`handleExploringEvent`, desbloqueando el modo explorar tras el clic del usuario), `communication.changed` (recibe directamente `'assistant.call'` y `'navigation.exploring'` sincronizados desde Session Storage decodificados vía `@onStorageChanged`), `'assistant.call'` (interpretar y ejecutar llamadas a herramientas de navegación emitidas por Assistant: `navigate`, `search`, `snapshot`, `scroll`, `back`, `reload`, `focus`, `open_window`, `close_tab`, `close_tabs`, `get_tabs`, `get_windows`, con soporte de aliases del SLM como `open_website`, `open_site`, `browse`, `search_details`, `search_properties`, `close`, `close_all_tabs`, `list_tabs`, `list_windows`, `filter_properties`, normalizando automáticamente prefijos de protocolo `https://`, nombres de portales como `fotocasa` y fallback de query o url, protegiendo siempre `nhikoTabId`), y reacciones a `tabs.*` (`tabs.opened`, `tabs.navigated`, `tabs.current`, `tabs.updated`, `tabs.closed`, `tabs.captured`, `tabs.dom-extracted`, `tabs.focused`, `tabs.window-opened`, `tabs.queried`, `tabs.windows-queried`, `tabs.error`)
- **Outputs**: `navigation.navigated`, `navigation.current`, `navigation.loaded`, `navigation.snapshot-result`, `navigation.closed`, `navigation.focused`, `navigation.window-opened`, `navigation.tabs`, `navigation.windows`, `navigation.session` (con `tabId`, `windowId`, `managedWindows`, `openTabs` descubiertas al arrancar mediante `BrowserWindowDetail` soportando `windowId` e `id` y mantenidas actualizadas tras consultas de `get_tabs` y `get_windows`, `isExploring` y `geolocation` reactiva basada en timezone, locale y portales web, emitido al bus y sincronizado a Session Storage vía `communication.set` para que AssistantUca actualice la memoria de Gemini Nano mediante appends automáticos sin hardcodes ni topónimos inventados), `navigation.error`, y comandos hacia `tabs.*` (incluyendo `tabs.query`, `tabs.query-windows` y `tabs.focus`) y `communication.set`
- **Startup Focus Guard & Exploration Gate**: Al arrancar, el foco se mantiene estrictamente en la pestaña de la extensión Nhiko (`app/pages/index.html`) mediante `tabs.focus`. Mientras el usuario no pulse el botón de explorar (`isExploring: false`), se bloquean preventivamente las acciones de navegación y no se adoptan pestañas externas que completen su carga. Al pulsar "Comenzar a explorar" / "Volver a explorar", `PageAppUca` emite `navigation.exploring: { exploring: true }` hacia Session Storage vía `Communication`, activando `isExploring: true` en `EngineNavigationUca` y habilitando a partir de ese momento la carga, navegación y foco en las páginas de navegación de la sesión.
- **Deterministic Reactive Architecture & Session Idempotency**: Opera sin sesión LLM propia, eliminando overhead y canalizando el contexto de página y ventanas en vivo hacia la memoria del modelo conversacional mediante `syncSession()` blindada con guardia idempotente `lastSyncedSessionKey` para erradicar dobles pulsos concurrentes de `navigation.session` y `communication.set`. En `OffscreenAssistantUca`, la recepción de `navigation.session` solo establece `navigatedResult` si el asistente se encontraba en `status: 'navigating'` y la sesión finaliza en `status: 'ready'`, impidiendo pulsos falsos de `assistant.navigated` durante la inicialización.

### [Voice UCA](file:///Users/milos/Documents/workspace/nhiko/packages/ucas/voice/SUMMARY.md) (`@nhiko/uca-voice`)
- **ID**: `voice` (Pages) / `offscreen-voice` (Offscreen)
- **Scopes**: Engine Offscreen / Pages (`./engine/offscreen`, `./offscreen`, `./pages`, `./constants`, `./types`, `./schema`)
- **AIM**: Orquestador cognitivo de síntesis de voz que desacopla drivers de audio, priorizando el motor neuronal Piper VITS en WASM con modelo propio empaquetado de Nhiko (`nhiko.onnx`, 100% local, cero backend ni llamadas de red), con fallback automático a Web Speech restringido estrictamente a voces locales (`localOnly: true`) si Piper no está disponible
- **Catalogs**: `OffscreenPiper` (`@nhiko/capability-piper/engine/offscreen` en Offscreen), `OffscreenWebSpeech` (`@nhiko/capability-web-speech/engine/offscreen` en Offscreen), `PagesWebSpeech` (`@nhiko/capability-web-speech/pages` en Pages)
- **Inputs**: `voice.setup` (`handleSetup`), `voice.stream` (`handleStream`), `voice.speak` (`handleSpeak`), `voice.stop` (`handleStop`), `voice.pause` (`handlePause`), `voice.resume` (`handleResume`), `voice.check-suitability` (`handleCheckSuitability`), y reacciones a los drivers (`piper.ready`, `piper.spoken`, `piper.stopped`, `piper.paused`, `piper.resumed`, `piper.suitability`, `piper.error`, `web-speech.setup-completed`, `web-speech.spoken`, `web-speech.stopped`, `web-speech.paused`, `web-speech.resumed`, `web-speech.suitability`, `web-speech.error`)
- **Outputs**: `voice.setup-completed`, `voice.speaking`, `voice.spoken`, `voice.stopped`, `voice.paused`, `voice.resumed`, `voice.suitability`, `voice.error`, y comandos hacia el driver activo (`piper.prepare`, `piper.stream`, `piper.speak`, `piper.stop`, `piper.pause`, `piper.resume`, `piper.check-suitability` / `web-speech.*`)
- **Decorators**: `@onDispositionEqual('driver', VoiceDriver.WEB_SPEECH)` para conmutar al respaldo Web Speech (con `localOnly: true`), y `@onDispositionChanged('lastDriverError')` para emitir `voice.error` respetando estrictamente el invariante 1 Handler = 1 Pulso.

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
- **Inputs**: `llm.configure`, `llm.available`, `llm.download`, `llm.create-session`, `llm.infer` (inferencias con prompt único), `llm.stream` (consume exclusivamente `ReadableStream` de entrada con chunks parciales/finales con aborto reactivo de streams previos en curso ante nuevos chunks finales), `llm.tool-result`, `llm.cancel`, `llm.clear`, `llm.destroy`, y reacciones a `PromptApi` (`prompt-api.streamed`) y `StreamTransformer` (`stream-transformer.transformed`)
- **Outputs**: `llm.status`, `llm.progress`, `llm.session-created`, `llm.response` (texto final), `llm.streamed` (ReadableStream transformado canalizado hacia Assistant sin emitir token por token en el bus UCA), `llm.stream-chunk` (chunks en tiempo real), `llm.call` (llamada a herramientas estructurada con fallback para modelos sin native calling), `llm.tokens`, `llm.error`, `communication.set`
- **Decorators**: `@onDispositionEqual('status', value)`, `@onDispositionPresent` para `downloadProgress`, `lastResponse`, `activeStreamAccumulated`, `activeToolCall`, `tokenUsage`, `lastError`, y `@onDispositionChanged('status')` para persistencia en Session Storage

### [StreamTransformer Capability](file:///Users/milos/Documents/workspace/nhiko/packages/capabilities/stream-transformer/SUMMARY.md) (`@nhiko/capability-stream-transformer`)
- **ID**: `stream-transformer`
- **Scopes**: Engine (`./engine`, `./constants`, `./types`, `./schema`)
- **AIM**: Transformar streams de texto o JSON en objetos validados chunk por chunk mediante Zod, aislando llamadas a herramientas cuando el driver no posee calling nativo
- **Inputs**: `stream-transformer.transform`
- **Outputs**: `stream-transformer.transformed` (emite ReadableStream normalizado y filtrado de loops junto con la demultiplexación incremental `{ stream, speechStream, chatStream, actions }` para voz, UI y WebMCP sin saturar el bus UCA con eventos por token), `stream-transformer.error`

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
- **AIM**: Orquestar el acceso a Chrome Built-in AI (Gemini Nano / LanguageModel) como UCA/Capability coordinando Service Worker y Offscreen a través de Communication, con soporte multisesión ('reflex', 'brain', 'default'), deduplicación concurrente in-flight de creación de sesión (evitando warmups dobles y avisos JIT) y fachada delgada pura sin colas ni control artificial
- **Catalogs**: `Communication` (`@nhiko/capability-communication/engine`)
- **Inputs**: `prompt-api.check-availability`, `prompt-api.download`, `prompt-api.create-session`, `prompt-api.infer`, `prompt-api.stream`, `prompt-api.append`, `prompt-api.abort`, `prompt-api.destroy`
- **Outputs**: `prompt-api.availability`, `prompt-api.progress`, `prompt-api.session-created`, `prompt-api.inferred`, `prompt-api.streamed`, `prompt-api.error`, `communication.set`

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
  2. **Paso 2 - Presentación y Micrófono** (`mic`): al hacer clic en "Continuar", el Stepper activa el paso 2 (preservando el paso 1 completado con `✓`), el encabezado pasa a "Presentación y Micrófono", el párrafo muestra la explicación de privacidad, se renderiza el selector de dispositivos Material 3 (`DeviceSelector`) con los micrófonos detectados y el botón se inicializa en "Permitir micrófono" desactivado (`disabled: true`, superficie `muted`) mientras Nhiko interviene por voz y texto (`continuar_paso2` -> `assistant.think`). `PageAppUca` inyecta en el prompt y contexto estructurado (`thinkContext`) los dispositivos de audio disponibles y la referencia al selector y botón de autorización para que Nhiko oriente al usuario con pleno conocimiento de los elementos interactivos en pantalla. Al concluir la locución (`assistant.spoken` -> `ready-to-request-mic`), el botón se habilita en superficie `brand`. Al pulsarlo, emite `setup.request-mic` delegando en `PageAppUca`. Al concederse (`setup.mic-granted`), remueve el selector de dispositivos (`device-selector.remove`) y avanza inmediatamente al paso 3.
  3. **Paso 3 - Finalización de Setup y Traspaso a Explore**: al concederse el permiso de micrófono en el paso 2, Setup transiciona directamente al paso 3 en el Stepper (`activeStep: 3`, `allCompleted: true`), actualiza el encabezado a "Modo Exploración", muestra el mensaje de preparación en el párrafo y renderiza el botón "Comenzar a explorar" (`picture_in_picture_alt`) bloqueado (`disabled: true`, `muted`) mientras el asistente habla (`microfono_concedido`); únicamente tras concluir la locución física (`assistant.spoken` -> `ready-to-explore`), el botón se habilita de forma interactiva en superficie `brand`. Al pulsar "Comenzar a explorar" en este Paso 3, SetupUca desmonta `#setup-card` (`card.remove`) y tras confirmarse `card.removed`, emite `setup.event` con `action: 'explore'` para que `PageAppUca` transicione a `ExploreUca`.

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
