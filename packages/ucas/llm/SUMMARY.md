# LLM UCA (`@nhiko/uca-llm`)

- **Kind**: UCA (`Uca<LlmBody>`)
- **ID**: `llm` (Engine) / `offscreen-llm` (Offscreen)
- **Package**: `@nhiko/uca-llm`
- **Source Files**: `src/engine/index.mts`, `src/engine/offscreen.mts`, `src/constants.mts`, `src/schema.mts`, `src/types.mts`
- **Scopes**: Engine / Offscreen (`./engine`, `./engine/offscreen`, `./constants`, `./types`, `./schema`)
- **Catalogs**:
  - `Communication` (`@nhiko/capability-communication/engine` o `engine/offscreen`)
  - `StreamTransformer` (`@nhiko/capability-stream-transformer/engine` o `engine/offscreen`)
  - `PromptApiUca` (`@nhiko/uca-prompt-api/engine` o `engine/offscreen`)
  - `FirebaseAi` (`@nhiko/capability-firebase-ai/engine` o `engine/offscreen`)
- **Core Dependency**: `@christian-marino-alvarez/uca-core@^0.1.3`, `@nhiko/capability-communication@*`, `@nhiko/capability-stream-transformer@*`, `@nhiko/uca-prompt-api@*`, `@nhiko/capability-firebase-ai@*`
- **AIM**: Orquestar modelos de lenguaje locales (`PromptApiUca`) y remotos/híbridos (`FirebaseAi` vía Gemini Developer API) tanto en Engine como directamente en Offscreen

## Signal Contract (`SignalType`)
### Inputs:
- `SignalType.CONFIGURE` = `"llm.configure"`
- `SignalType.AVAILABLE` = `"llm.available"`
- `SignalType.DOWNLOAD` = `"llm.download"`
- `SignalType.CREATE_SESSION` = `"llm.create-session"` (crear explícitamente la sesión del modelo de lenguaje; cuando el driver efectivo es `gemini` sin Prompt API local disponible, resuelve de forma inmediata o tras `firebase-ai.ready` emitiendo `llm.session-created`, soportando `isolatedBridge: true` para instancias técnicas como `Dispatcher`)
- `SignalType.INFER` = `"llm.infer"` (enruta `intent: 'tooling' | 'reasoning'` o peticiones con `tools` hacia `firebase-ai.infer` en modo `prefer_in_cloud` con `tools` / `functionCallingMode` nativos cuando Firebase AI está listo y online, con fallback automático a `prompt-api.infer` preservando `useFreshClone: true`, `responseConstraint` y `omitResponseConstraintInput` ante error/offline; normaliza `functionCalls[0]` a JSON `{ tool, args }`)
- `SignalType.STREAM` = `"llm.stream"` (recibe `ReadableStream` de entrada; en `fast`/`conversational` prioriza `PromptApi` en `local-first` y conmuta automáticamente a `firebase-ai.stream` en modo `prefer_on_device` cuando `promptApiStatus === 'no'` o `policy === 'remote-only'`, reutilizando `PipeIncomingStreamToTransformer` + `StreamTransformer`)
- `SignalType.APPEND` = `"llm.append"` (inyectar contenido directamente en el contexto del modelo sin disparar inferencia delegando en `prompt-api.append`, o encolando en `pendingAppends` para `history` de `firebase-ai.stream` si el driver primario es `gemini`)
- `SignalType.TOOL_RESULT` = `"llm.tool-result"`
- `SignalType.CANCEL` = `"llm.cancel"`
- `SignalType.CLEAR` = `"llm.clear"`
- `SignalType.DESTROY` = `"llm.destroy"`
- **Reacciones internas a Firebase AI**: `firebase-ai.ready`, `firebase-ai.availability`, `firebase-ai.inferred` (propaga `lastInferenceSource` y `lastModel`), `firebase-ai.streamed`, `firebase-ai.error` (fallback automático hacia `PromptApi` salvo `remote-only` o ausencia de Nano)

### Outputs:
- `SignalType.STATUS` = `"llm.status"`
- `SignalType.PROGRESS` = `"llm.progress"`
- `SignalType.SESSION_CREATED` = `"llm.session-created"` (notificación de sesión creada y lista vía `@onDispositionChanged('sessionCreatedEventId')`)
- `SignalType.RESPONSE` = `"llm.response"` (`{ text, status, usage?, inferenceSource?, driver?, model? }`)
- `SignalType.STREAM_CHUNK` = `"llm.stream-chunk"`
- `SignalType.STREAMED` = `"llm.streamed"` (ReadableStream continuo `{ stream, speechStream, chatStream, inferenceSource?, driver? }` entregado a AssistantUca, libre de Promises)
- `SignalType.CALL` = `"llm.call"`
- `SignalType.INTENT` = `"llm.intent"` (intención estructurada `{ purpose, context, workflowState?, state?, requirements? }` recibida por pulso `stream-transformer.intent`)
- `SignalType.TOKENS` = `"llm.tokens"`
- `SignalType.QUOTA` = `"llm.quota"` (estado de cuota de contexto propagado desde `prompt-api.quota`)
- `SignalType.ERROR` = `"llm.error"`
- **Comandos hacia capabilities hijas**: `prompt-api.*`, `firebase-ai.configure` (autoinicializado en `onReady()` desde `__NHIKO_FIREBASE_BUILD_CONFIG__`), `firebase-ai.infer`, `firebase-ai.stream`, `firebase-ai.abort`, `communication.set`, `stream-transformer.transform`

## Scopes
- **`./engine` (`LlmUca`)**:
  - Corre en el Service Worker.
  - Inerva `Communication`, `StreamTransformer`, `PromptApiUca` y `EngineFirebaseAi`.
  - **Cero variables de clase**: Toda la data y estado de sesión, enrutamiento híbrido y streaming (`hasActiveSession`, `isCreatingSession`, `sessionCreationId`, `sessionCreatedEventId`, `forceRecreateSession`, `pendingStreamPrompt`, `pendingAppends`, `pendingAppendFlushText`, `appendFlushId`, `lastResponse`, `responseEventId`, `pendingStreamedResult`, `streamedEventId`, `activeStreamExecutionId`, `cancelExecutionId`, `activePromptApiStreamReader`, `firebaseConfigured`, `firebaseReady`, `firebaseOnline`, `firebaseConfigureExecutionId`, `firebaseInferExecutionId`, `firebaseStreamExecutionId`, `firebaseCancelExecutionId`, `pendingFirebaseOperation`, `lastIntent`, `lastInferenceSource`, `lastModel`) reside exclusivamente en `disposition.aim.body` (`LlmBody`), actualizándose mediante mutación atómica con `this.updateDisposition({ ... })`.
- **Cero acceso directo a `LanguageModel` ni dual-pulse**: En `handleAvailable` emite `prompt-api.check-availability` vía `@onDispositionChanged('availabilityCheckId')` para actualizar `suitability.promptApiStatus` reactivamente en `handlePromptApiAvailability`; si `availability === 'no'` (o `prompt-api.error` en `create-session`) con `firebaseReady` y `policy !== 'local-only'`, promueve automáticamente el driver a `gemini` (`hasActiveSession: true`, `status: 'ready'`); incluye `CommunicationSignalType.SET_COMPLETED` en `reactTo` para mantener `Communication` inervado; y emite estrictamente 1 `llm.call` por `@onDispositionChanged('toolCallEventId')` encolando el resto para `handleToolResult`.
- **Invariante 1 Handler = 1 Pulso y Cero Dual-Pulse**: Ningún método mezcla `updateDisposition` con `this.pulse` ni ningún decorador `@onDisposition*` vuelve a llamar `updateDisposition`; tampoco mantiene `await`/Promises en la UCA (`StreamTransformer` resuelve sus promesas a nivel de capability primitiva y emite pulsos `stream-transformer.intent` y `stream-transformer.actions`). `handleAppend` encola en `pendingAppends` cuando la sesión aún no está activa o está ocupada (`STREAMING`/`INFERRING`) y drena vía `appendFlushId` (`@onDispositionChanged('appendFlushId')` -> `prompt-api.append`) al volver a `READY`; `handleStreamTransformerTransformed`, `handleStreamTransformerIntent` y `handleStreamTransformerActions` actualizan únicamente `disposition`, delegando en `@onDispositionChanged` independientes la emisión de `llm.streamed`, `llm.intent` y `llm.call` (`{ callId, name, args, tool, arguments }`).
  - **Single Return per Method**: Ningún método ni función contiene retornos tempranos (`return;`), garantizando un único punto de salida mediante guardas lógicas positivas.
  - **Aislamiento de Dominio**: No realiza llamadas directas a `writeSignal`; la sincronización a Session Storage se efectúa exclusivamente mediante pulsos `communication.set` (`CommunicationSignalType.SET`).
  - Reacciona a `llm.create-session` (emitido en Step 1 por Assistant durante la preparación, al pasar a modo exploración con `resetBase: true`, o al rotar cuota con `cloneFromBase: true`) incrementando `sessionCreationId`, lo que activa `@onDispositionChanged('sessionCreationId')` para despachar `prompt-api.create-session` con `systemInstruction`, `initialPrompts`, idioma, `force`, `cloneFromBase`, `resetBase` y parámetros calibrados, evitando bloqueos por igualdad booleana (`sessionRequested: true -> true`) y creaciones prematuras con directivas vacías durante `availability` o `append`. En `llm.download` sincroniza `hasActiveSession: false` con el ciclo de sonda de `PromptApi`.
  - Reacciona a `prompt-api.session-created` marcando la sesión activa como lista (`hasActiveSession: true`, `isCreatingSession: false`, `sessionCreated: true`): si existe un `pendingStreamPrompt` encolado mientras se creaba la sesión, incrementa atómicamente `activeStreamExecutionId` despachando `prompt-api.stream` de inmediato sin perder el turno; de lo contrario transiciona a `status: LlmStatus.READY` y notifica `llm.session-created` hacia Assistant.
  - Reacciona a `llm.stream`: consume exclusivamente el `ReadableStream` de entrada iterativamente. Ignora chunks parciales especulativos (`!chunk.isFinal`) para no duplicar la inyección ni contaminar la caché KV antes del turno sellado (reservando `llm.append` a `handleAppend` para resúmenes e inyecciones de contexto); al recibir el chunk final (`chunk.isFinal === true`), si la sesión aún no está activa encola `pendingStreamPrompt` (iniciando `sessionCreationId` con las directivas del payload si no estaba creándose) sin lanzar `prompt-api.stream` contra `activeSession: null`, y si la sesión ya está activa incrementa `activeStreamExecutionId` activando `@onDispositionChanged('activeStreamExecutionId')` para despachar `prompt-api.stream` al instante. Al completarse el stream en `StreamTransformer`, un pipeline de seguimiento (`TransformStream.flush`) conectado a `speechStream` (o `stream` fallback) transiciona `status` de vuelta a `LlmStatus.READY` en cuanto el audio finaliza su consumo. En `llm.cancel` aborta el reader y pulsa `prompt-api.abort` sin incrementar `activeStreamExecutionId`.
  - Reacciona a `prompt-api.error` en streams sin chunks previos (`activeStreamAccumulated === ''`) conservando una única vez `pendingStreamPrompt` (`retriedLastPromptOnError`) para re-despachar automáticamente el turno tras recrear la sesión limpia.
- Reacciona a `prompt-api.streamed` canalizando el `ReadableStream` nativo hacia `StreamTransformer` (`stream-transformer.transform`).
  - Reacciona a `stream-transformer.transformed` emitiendo un único pulso `llm.streamed` con el `ReadableStream<string>` transformado hacia `AssistantUca` (1 Handler = 1 Pulso), eliminando por completo la saturación del bus UCA con pulsos por token.
- **`./engine/offscreen` (`OffscreenLlmUca`)**:
  - Corre directamente en el documento Offscreen.
  - Inerva `Communication`, `OffscreenStreamTransformer` y `OffscreenPromptApiUca` sin necesidad de saltos IPC entre Service Worker y Offscreen para el ciclo LLM.
  - Hereda el consumo reactivo de stream y la gestión sin variables de clase de `LlmUca`, procesando chunks parciales como appends y chunks finales como inferencia streaming.
  - Reacciona a `prompt-api.streamed` canalizando hacia `StreamTransformer` y entregando el `ReadableStream` transformado hacia `AssistantUca` vía `llm.streamed`.
