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

## Scopes
- **`./engine` (`LlmUca`)**:
  - Corre en el Service Worker.
  - Inerva `Communication`, `StreamTransformer` y `PromptApiUca`.
  - Reacciona a `prompt-api.session-created` marcando la sesión activa como lista y orquesta `prompt-api.create-session` antes de emitir appends o streams.
  - Reacciona a `prompt-api.streamed` consumiendo el `ReadableStream` de Prompt API y trazando cada chunk en consola.
- **`./engine/offscreen` (`OffscreenLlmUca`)**:
  - Corre directamente en el documento Offscreen.
  - Inerva `Communication`, `OffscreenStreamTransformer` y `OffscreenPromptApiUca` sin necesidad de saltos IPC entre Service Worker y Offscreen para el ciclo LLM.
  - Reacciona a `prompt-api.session-created` marcando la sesión activa como lista y orquesta `prompt-api.create-session` antes de emitir appends o streams.
  - Reacciona a `prompt-api.streamed` consumiendo directamente el `ReadableStream` de `OffscreenPromptApiUca` y trazando cada chunk en consola.
