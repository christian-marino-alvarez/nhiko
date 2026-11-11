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
- **Core Dependency**: `@christian-marino-alvarez/uca-core@^0.1.3`, `@nhiko/capability-communication@*`, `@nhiko/capability-stream-transformer@*`, `@nhiko/uca-prompt-api@*`
- **AIM**: Orquestar modelos de lenguaje locales y remotos tanto en Engine como directamente en Offscreen

## Signal Contract (`SignalType`)
### Inputs:
- `SignalType.CONFIGURE` = `"llm.configure"`
- `SignalType.AVAILABLE` = `"llm.available"`
- `SignalType.DOWNLOAD` = `"llm.download"`
- `SignalType.CREATE_SESSION` = `"llm.create-session"` (crear explícitamente la sesión del modelo de lenguaje)
- `SignalType.INFER` = `"llm.infer"`
- `SignalType.STREAM` = `"llm.stream"` (recibe exclusivamente `ReadableStream` de entrada propagando `initialPrompts`, `systemInstruction`, `temperature: 0.62`, `topK: 30` y `responseConstraint` hacia PromptApi con aborto reactivo de streams previos en curso ante nuevos chunks finales)
- `SignalType.TOOL_RESULT` = `"llm.tool-result"`
- `SignalType.CANCEL` = `"llm.cancel"`
- `SignalType.CLEAR` = `"llm.clear"`
- `SignalType.DESTROY` = `"llm.destroy"`

### Outputs:
- `SignalType.STATUS` = `"llm.status"`
- `SignalType.PROGRESS` = `"llm.progress"`
- `SignalType.SESSION_CREATED` = `"llm.session-created"` (notificación de sesión creada y lista)
- `SignalType.RESPONSE` = `"llm.response"`
- `SignalType.STREAM_CHUNK` = `"llm.stream-chunk"`
- `SignalType.STREAMED` = `"llm.streamed"` (ReadableStream continuo transformado hacia AssistantUca, conteniendo `stream`, `speechStream`, `chatStream` y `actions` resueltos por StreamTransformer)
- `SignalType.CALL` = `"llm.call"`
- `SignalType.TOKENS` = `"llm.tokens"`
- `SignalType.ERROR` = `"llm.error"`

## Scopes
- **`./engine` (`LlmUca`)**:
  - Corre en el Service Worker.
  - Inerva `Communication`, `StreamTransformer` y `PromptApiUca`.
  - Reacciona a `prompt-api.session-created` marcando la sesión activa como lista y orquesta `prompt-api.create-session` antes de emitir appends o streams.
  - Reacciona a `llm.stream`: consume exclusivamente el `ReadableStream` de entrada iterativamente. Por cada chunk parcial (`!chunk.isFinal`), efectúa un append al contexto (`prompt-api.append`); al recibir el chunk final (`chunk.isFinal === true`), ejecuta la inferencia en streaming (`prompt-api.stream`). Si ya existe un stream en ejecución (`status === STREAMING`), aborta reactivamente la inferencia previa mediante `prompt-api.abort` y cancelación de reader antes de iniciar la nueva. Invocaciones con prompt directo corresponden al input `llm.infer`.
  - Reacciona a `prompt-api.streamed` canalizando el `ReadableStream` nativo hacia `StreamTransformer` (`stream-transformer.transform`).
  - Reacciona a `stream-transformer.transformed` emitiendo un único pulso `llm.streamed` con el `ReadableStream<string>` transformado hacia `AssistantUca` (1 Handler = 1 Pulso), eliminando por completo la saturación del bus UCA con pulsos por token.
- **`./engine/offscreen` (`OffscreenLlmUca`)**:
  - Corre directamente en el documento Offscreen.
  - Inerva `Communication`, `OffscreenStreamTransformer` y `OffscreenPromptApiUca` sin necesidad de saltos IPC entre Service Worker y Offscreen para el ciclo LLM.
  - Hereda el consumo reactivo de stream de `LlmUca`, procesando chunks parciales como appends y chunks finales como inferencia streaming.
  - Reacciona a `prompt-api.streamed` canalizando hacia `StreamTransformer` y entregando el `ReadableStream` transformado hacia `AssistantUca` vía `llm.streamed`.
