# Assistant UCA (`@nhiko/uca-assistant`)

- **Kind**: UCA (`Uca<AssistantBody>`)
- **ID**: `assistant` (Engine) / `offscreen-assistant` (Offscreen)
- **Package**: `@nhiko/uca-assistant`
- **Source Files**: `src/engine/index.mts`, `src/engine/offscreen.mts`, `src/pages/index.mts`, `src/constants.mts`, `src/schema.mts`, `src/types.mts`
- **Scopes**: Engine / Offscreen / Pages (`./engine`, `./engine/offscreen`, `./pages`, `./constants`, `./types`, `./schema`)
- **Catalogs**:
  - `Communication` (`@nhiko/capability-communication/engine` / `engine/offscreen` / `pages`)
  - `LlmUca` (`@nhiko/uca-llm/engine` / `engine/offscreen`)
  - `OffscreenHearingUca` (`@nhiko/uca-hearing/engine/offscreen`, en Offscreen)
  - `OffscreenVoiceUca` (`@nhiko/uca-voice/engine/offscreen`, en Offscreen)
- **Core Dependency**: `@christian-marino-alvarez/uca-core@^0.1.3`, `@nhiko/capability-communication@*`, `@nhiko/uca-llm@*`, `@nhiko/uca-hearing@*`, `@nhiko/uca-voice@*`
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
- `HearingSignalType.FEED_SPOKEN` = `"hearing.feed-spoken"`
- `LlmSignalType.STREAM` = `"llm.stream"`
- `LlmSignalType.CREATE_SESSION` = `"llm.create-session"`

## Cognitive Session & Structured Output Schemas
- **`rulesSchema` / `RulesConfig`**: Define la personalidad y directivas ontológicas del asistente (`assistantName`, `role`, `tone`, `rules`, `limits`, `tools` WebMCP). Despojado de determinismos procedurales, listas negativas de palabras y ejemplos rígidos: el rol se concibe como un compañero cercano y cómplice que ya conoce a la persona, con tono profundamente humano, cálido, sereno y sobrio, sin fórmulas ceremoniales ni muletillas corporativas ("perfecto", "genial", "estoy aquí para..."), comprendiendo la totalidad vivencial del usuario (economía real, ritmo cotidiano, anhelos íntimos) y compartiendo sabiduría situada sobre el hogar.
- **`sessionSchema` / `ConversationSession`**: Mantiene el estado continuo de la conversación (`time` ISO, `lastDialog`, `summary`, `goal`, `actionsDone`).
- **`navigationSessionSchema` / `NavigationSession`**: Contexto web de la pestaña activa (`sessionId`, `urlsVisited`, `currentUrl`).
- **`assistantResponseSchema` / `AssistantResponse`**: Salida estructurada de Gemini Nano (`responseConstraint`) con orden estricto de claves:
  1. `speech`: Texto oral 100% limpio (fonético, números en palabras, sin markdown ni sintaxis visual) para streaming inmediato a Piper VITS.
  2. `chat`: Texto visual enriquecido en Markdown para renderizar en la interfaz del chat.
  3. `actions`: Array estructurado de acciones WebMCP a ejecutar (`tool`, `params`).
- **Compilador y formateador de contexto (`constants.mts`)**:
  - `compileSystemPrompt(rules, lang)`: Compila el `systemPrompt` estático para `LanguageModel.create()` preservando la KV-Cache de Chrome con cabeceras idiomáticas localizadas e integrando el contrato estricto de salida JSON estructurada (`DEFAULT_OUTPUT_FORMAT_INSTRUCTIONS` / `resolveOutputFormatInstruction`).
  - `resolveInitialPrompts(lang)`: Provee ejemplares conversacionales Few-Shot nativos (`initialPrompts`) articulando el habla oral cercana en grupos fónicos de 7–12 palabras con comas prosódicas y oraciones conectadas sin micro-aperturas rígidas de acuse de recibo, alineando el campo `chat` a un reflejo conciso y cálido de 1–2 líneas con cifras estándar y acciones WebMCP (`filter_properties`).
  - Parámetros de muestreo calibrados: `DEFAULT_ASSISTANT_TEMPERATURE = 0.62` y `DEFAULT_ASSISTANT_TOP_K = 30` propagados a través de `LlmUca` y `PromptApiUca` junto a `responseConstraint` nativo de Gemini Nano para maximizar riqueza expresiva, conectores orales y espontaneidad sin pérdida de validez estructural.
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
  7. **Integridad acústica**: Lenguaje exclusivamente oral con puntuación estándar regulando las pausas de respiración VITS sin sintaxis visual, caracteres de marcado, símbolos ni paréntesis. SetupUca solo envía policy/intent/language, sin inyectar prompts.

## Scopes
- **`./engine` (`AssistantUca`)**:
  - Corre en el Service Worker.
  - Inerva `LlmUca` y `Communication`.
  - Recibe el stream transformado de LLM (`llm.streamed`) consumiendo el `ReadableStream` para emitir `assistant.stream` localmente y sincronizar con Session Storage mediante throttling.
- **`./engine/offscreen` (`OffscreenAssistantUca`)**:
  - Corre en el documento Offscreen con acceso completo al DOM Window (Prompt API nativo o WASM).
  - Inerva `OffscreenLlmUca`, `Communication`, `OffscreenHearingUca` y `OffscreenVoiceUca`.
  - Mapea de forma unificada `communication.changed` multiplexando eventos de Session Storage (`assistant.check-suitability`, `assistant.configure`, `assistant.download`, `assistant.prepare`, `assistant.listen`, `assistant.think`) para garantizar que `uca-core` no descarte puertos subsiguientes.
  - Al recibir `assistant.think`, ejecuta `handleThink` empaquetando el prompt en un `ReadableStream` con chunk final (`isFinal: true`) y despachándolo a `llm.stream` con intent `CONVERSATIONAL` para cumplir estrictamente el contrato consumidor de streams de `LlmUca.handleStream`.
  - Al recibir `assistant.listen`, emite `hearing.start` hacia `OffscreenHearingUca`.
  - Recibe `hearing.stream` desde `OffscreenHearingUca` (`SileroVad` + `SpeechRecognition`) ya limpio, estable y purgado de eco acústico. Cuando un delta trae `bargeIn: true` (procesado con prioridad), `interruptAssistantSpeech` aborta la locución física (`voice.stop`), la ramificación de UI y transiciona a `listening`. Al completarse el turno (`processFinalChunk`), ante una intención de parada (`isStopIntent`) transiciona a `waiting`, notifica `hearing.feed-spoken` (`isSpeaking: true`) y emite la confirmación serena por voz (`resolveStopAckMessage`); en caso contrario canaliza el turno hacia `llm.stream`.
  - Al recibir `llm.streamed`, transiciona a `status: 'speaking'` y procesa el stream con el demultiplexor incremental `createAssistantStreamDemux` (`src/json-stream-demux.mts`):
    - `speechStream`: extrae el texto oral desescapado de `"speech"` y lo canaliza mediante `stream.tee()` hacia `voice.stream` (`OffscreenVoiceUca` para Piper VITS) y `hearing.feed-stream` (`OffscreenHearingUca` para cancelación de eco). Se cierra inmediatamente al terminar la clave `"speech"`, evitando que Piper reciba tokens de Markdown o JSON.
    - `chatStream`: extrae el texto visual de `"chat"` y lo transmite incrementalmente hacia Session Storage para Document PiP (`assistant.stream`).
    - `actionsPromise`: resuelve el array de acciones estructuradas de `"actions"` emitiendo `assistant.call` para cada herramienta WebMCP.
    - Modo passthrough automático: si la respuesta no es JSON, ambas ramas reciben el texto íntegro para total compatibilidad hacia atrás. Al completarse `voice.spoken`, transiciona a `status: 'listening'` y emite `assistant.spoken`.
- **`./pages` (`PagesAssistantUca`)**:
  - Corre en páginas de la extensión (ej. Setup o futuro PiP).
  - Inerva `Communication` y actúa como puente desacoplado hacia `OffscreenAssistantUca`.
  - Mapea de forma unificada `communication.changed` multiplexando eventos de Session Storage (`assistant.suitability`, `assistant.progress`, `assistant.available`, `assistant.ready`, `assistant.stream`, `assistant.response`, `assistant.spoken`). Emite `assistant.spoken` al completarse la locución en Offscreen.
