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
  - `OffscreenVoiceUca` (`@nhiko/uca-voice/engine/offscreen`, en Offscreen)
- **Core Dependency**: `@christian-marino-alvarez/uca-core@^0.1.3`, `@nhiko/capability-communication@*`, `@nhiko/uca-llm@*`, `@nhiko/capability-speech-recognition@*`, `@nhiko/uca-voice@*`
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
- `LlmSignalType.STREAMED` = `"llm.streamed"` (reemplaza a stream-chunk, consumiendo ReadableStream transformado)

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
- `SpeechRecognitionSignalType.FEED_SPOKEN` = `"speech-recognition.feed-spoken"`
- `LlmSignalType.STREAM` = `"llm.stream"`
- `LlmSignalType.CREATE_SESSION` = `"llm.create-session"`

## Innate System Directives (`DEFAULT_SYSTEM_INSTRUCTIONS`)
- Custodiadas de forma innata y desacoplada en `constants.mts` por idioma (`es`, `en`, `de`, `fr`, `ja`), resueltas dinámicamente mediante `resolveSystemInstruction(lang)`.
- Diseñadas bajo principios cognitivos ontológicos abstractos y sin determinismos procedurales ni listas negativas de palabras:
  1. **Inmediatez comunicativa**: Ir al núcleo del mensaje con naturalidad y concisión, prescindiendo de fórmulas fijas, preámbulos o muletillas de apertura.
  2. **Preservación léxica y toponímica**: Fidelidad absoluta a nombres propios, términos geográficos y barrios sin diacríticos ajenos.
  3. **Adaptabilidad situacional**: Asimilación orgánica de interrupciones o pausas con serenidad y espontaneidad humana.
  4. **Claridad numérica**: Verbalización íntegra de cantidades y superficies en palabras completas para síntesis fluida.
  5. **Integridad acústica**: Lenguaje exclusivamente oral con puntuación estándar regulando las pausas de respiración VITS sin sintaxis visual, caracteres de marcado, símbolos ni paréntesis. SetupUca solo envía policy/intent/language, sin inyectar prompts.

## Scopes
- **`./engine` (`AssistantUca`)**:
  - Corre en el Service Worker.
  - Inerva `LlmUca` y `Communication`.
  - Recibe el stream transformado de LLM (`llm.streamed`) consumiendo el `ReadableStream` para emitir `assistant.stream` localmente y sincronizar con Session Storage mediante throttling.
- **`./engine/offscreen` (`OffscreenAssistantUca`)**:
  - Corre en el documento Offscreen con acceso completo al DOM Window (Prompt API nativo o WASM).
  - Inerva `OffscreenLlmUca`, `Communication`, `OffscreenSpeechRecognition` y `OffscreenVoiceUca`.
  - Mapea de forma unificada `communication.changed` multiplexando eventos de Session Storage (`assistant.check-suitability`, `assistant.configure`, `assistant.download`, `assistant.prepare`, `assistant.listen`, `assistant.think`) para garantizar que `uca-core` no descarte puertos subsiguientes.
  - Al recibir `assistant.think`, ejecuta `handleThink` empaquetando el prompt en un `ReadableStream` con chunk final (`isFinal: true`) y despachándolo a `llm.stream` con intent `CONVERSATIONAL` para cumplir estrictamente el contrato consumidor de streams de `LlmUca.handleStream`.
  - Al recibir `assistant.listen`, emite `speech-recognition.start` hacia `OffscreenSpeechRecognition`.
  - Recibe `speech-recognition.stream` que ya viene completamente limpio, estable y purgado de eco acústico directamente desde `SpeechRecognition`. No realiza filtros léxicos de eco en Assistant; únicamente orquesta y canaliza los deltas/segmentos finales hacia el LLM descartando estrictamente (`shouldIgnoreChunk`) todo chunk recibido durante `speaking`, `typing`, `thinking` o mientras `isVoiceStreaming` esté activo para evitar que la voz emitida por los altavoces se reinyecte al LLM. Cuando un delta trae `bargeIn: true` (procesado siempre con prioridad antes del descarte), `interruptAssistantSpeech` aborta la locución física en hardware (`voice.stop`), la ramificación de UI y transiciona a `listening` para permitir que la interrupción del usuario prosiga normalmente. Al completarse el turno del usuario (`processFinalChunk`): si el texto cumple un patrón de parada o desistimiento (`isStopIntent`: "no quiero que hagas nada", "déjalo", "para", "espera", etc.), transiciona inmediatamente a `waiting`, alimenta la confirmación a SpeechRecognition (`speech-recognition.feed-spoken` con `isSpeaking: true`) para supresión de autoescucha inmediata, emite la confirmación serena y cercana por voz (`resolveStopAckMessage`) y cancela cualquier inferencia con el LLM; en caso contrario, canaliza el turno completo de forma limpia hacia el LLM sin inyecciones forzadas ni coletillas rígidas (`ATTENTION_NOTE` eliminado), dejando que el modelo responda con espontaneidad y calidez humana. En locución puntual directa (`onOffscreenStatusSpeaking`), también notifica preventivamente `feed-spoken` a SpeechRecognition.
  - Al recibir el stream transformado del LLM (`llm.streamed`), transiciona la disposición a `status: 'speaking'` y ramifica el `ReadableStream<string>` nativo mediante `stream.tee()` en `[voiceStream, echoStream, uiStream]`. Despacha inmediatamente `voiceStream` hacia `OffscreenVoiceUca` (`voice.stream`), `echoStream` hacia `OffscreenSpeechRecognition` (`speech-recognition.feed-stream`) para que el motor de voz aprenda y suprima el eco en origen, y consume `uiStream` de forma asíncrona para sincronizar los tokens con la ventana flotante PiP (`assistant.stream`), cumpliendo estrictamente el invariante 1 Handler = 1 Pulso sin contención de lectores. Al completarse la locución física en el driver (`voice.spoken`), transiciona nuevamente a `status: 'listening'` y emite `assistant.spoken`.
- **`./pages` (`PagesAssistantUca`)**:
  - Corre en páginas de la extensión (ej. Setup o futuro PiP).
  - Inerva `Communication` y actúa como puente desacoplado hacia `OffscreenAssistantUca`.
  - Mapea de forma unificada `communication.changed` multiplexando eventos de Session Storage (`assistant.suitability`, `assistant.progress`, `assistant.available`, `assistant.ready`, `assistant.stream`, `assistant.response`, `assistant.spoken`). Emite `assistant.spoken` al completarse la locución en Offscreen.
