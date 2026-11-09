# Assistant UCA (`@nhiko/uca-assistant`)

- **Kind**: UCA (`Uca<AssistantBody>`)
- **ID**: `assistant` (Engine) / `offscreen-assistant` (Offscreen)
- **Package**: `@nhiko/uca-assistant`
- **Source Files**: `src/engine/index.mts`, `src/engine/offscreen.mts`, `src/pages/index.mts`, `src/constants.mts`, `src/schema.mts`, `src/types.mts`
- **Scopes**: Engine / Offscreen / Pages (`./engine`, `./engine/offscreen`, `./pages`, `./constants`, `./types`, `./schema`)
- **Catalogs**:
  - `Communication` (`@nhiko/capability-communication/engine` / `engine/offscreen` / `pages`)
  - `LlmUca` (`@nhiko/uca-llm/engine` / `engine/offscreen`)
  - `OffscreenSpeechRecognition` (`@nhiko/capability-speech-recognition/engine/offscreen`, en Offscreen)
- **Core Dependency**: `@christian-marino-alvarez/uca-core@^0.1.3`, `@nhiko/capability-communication@*`, `@nhiko/uca-llm@*`, `@nhiko/capability-speech-recognition@*`
- **AIM**: Gestionar las acciones, habla, navegación y pensamiento del asistente cognitivo tanto en Engine como en Offscreen (ejecución autónoma y persistente) y Pages (proxy reactivo vía Session Storage)

## Catalogs
- `Communication` (`@nhiko/capability-communication/engine`, `engine/offscreen` o `pages`)
- `LlmUca` (`@nhiko/uca-llm/engine` o `engine/offscreen`)

## Statuses (`AssistantStatus`)
- `'downloaded'`: Modelo o recursos del asistente descargados y presentes localmente.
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

### Salidas de estado y ciclo de vida (Outputs):
- `SignalType.SUITABILITY` = `"assistant.suitability"`
- `SignalType.PROGRESS` = `"assistant.progress"`
- `SignalType.AVAILABLE` = `"assistant.available"`
- `SignalType.STREAM` = `"assistant.stream"`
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
- `LlmSignalType.STREAM` = `"llm.stream"`
- `LlmSignalType.CREATE_SESSION` = `"llm.create-session"`

## Scopes
- **`./engine` (`AssistantUca`)**:
  - Corre en el Service Worker.
  - Inerva `LlmUca` y `Communication`.
- **`./engine/offscreen` (`OffscreenAssistantUca`)**:
  - Corre en el documento Offscreen con acceso completo al DOM Window (Prompt API nativo o WASM).
  - Inerva `OffscreenLlmUca`, `Communication` y `OffscreenSpeechRecognition`.
  - Mapea de forma unificada `communication.changed` multiplexando eventos de Session Storage (`assistant.check-suitability`, `assistant.configure`, `assistant.download`, `assistant.prepare`, `assistant.listen`) para garantizar que `uca-core` no descarte puertos subsiguientes.
  - Al recibir `assistant.listen`, emite `speech-recognition.start` hacia `OffscreenSpeechRecognition`.
  - Recibe `speech-recognition.stream` y lo transforma con un `TransformStream`. Emite `assistant.transcript` hacia Communication para el Document PiP y discrimina los chunks entre parciales y finales (`isFinal`), compartiendo el `ReadableStream` resultante hacia `OffscreenLlmUca` mediante `llm.stream`. OffscreenAssistant ya no consume el stream ni emite señales discretas `llm.append`.
- **`./pages` (`PagesAssistantUca`)**:
  - Corre en páginas de la extensión (ej. Setup o futuro PiP).
  - Inerva `Communication` y actúa como puente desacoplado hacia `OffscreenAssistantUca`.
  - Mapea de forma unificada `communication.changed` multiplexando eventos de Session Storage (`assistant.suitability`, `assistant.progress`, `assistant.available`, `assistant.ready`, `assistant.stream`, `assistant.response`).
