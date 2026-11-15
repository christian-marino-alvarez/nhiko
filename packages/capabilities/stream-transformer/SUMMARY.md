# StreamTransformer (`@nhiko/capability-stream-transformer`)

- **Kind**: Capability (`Capability<StreamTransformerBody>`)
- **ID**: `stream-transformer` (Engine) / `offscreen-stream-transformer` (Offscreen)
- **Package**: `@nhiko/capability-stream-transformer`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/json-demux.mts`, `src/engine/index.mts`, `src/engine/offscreen.mts`
- **Scopes**: Engine / Offscreen (`./engine`, `./engine/offscreen`, `./constants`, `./types`, `./schema`)
- **Core Dependency**: `@christian-marino-alvarez/uca-core@^0.1.4`, `zod`
- **AIM**: Transformar streams de texto o JSON en objetos validados chunk por chunk mediante Zod, aislando fallbacks de function calling en Engine y Offscreen

## Scopes
- **`./engine` (`StreamTransformer`)**: En Service Worker.
- **`./engine/offscreen` (`OffscreenStreamTransformer`)**: En documento Offscreen.

## Signal Contract (`SignalType`)
### Inputs:
- `SignalType.TRANSFORM` = `"stream-transformer.transform"`: Procesa y normaliza un `ReadableStream<string>` completo.

### Outputs:
- `SignalType.TRANSFORMED` = `"stream-transformer.transformed"`: Emite estrictamente 1 pulso (`1 Handler = 1 Pulso`, sin `updateDisposition` dual) con el `ReadableStream<string>` transformado de forma continua (normalizando deltas y aislando bucles degenerativos con contenido alfanumérico real `>= 4` chars en ventanas de `8–42` chars, inmune a indentación JSON o separadores Markdown) junto con la demultiplexación incremental `{ stream, speechStream, chatStream, actions, streamId }`.
- `SignalType.ERROR` = `"stream-transformer.error"`: Notifica errores en el procesamiento del stream.

## Helper Functions & Web Streams
- `createJsonStreamDemux(sourceStream, signal)`: Parser incremental en Web Streams que despieza en tiempo real las respuestas estructuradas (`{ speech, chat, actions }`), purgando además caracteres CJK/Hangul espurios en `speech` y `chat`:
  - `speechStream`: contenido oral limpio (desescapado y libre de CJK/Hangul) emitido inmediatamente a Piper VITS, cerrándose en cuanto finaliza el campo `"speech"` sin esperar al resto del stream.
  - `chatStream`: contenido visual en Markdown emitido hacia Document PiP / UI.
  - `actionsPromise`: array estructurado `ParsedStreamAction[]` resuelto y normalizado al formato nativo Gemini / WebMCP `{ name, args, callId?, tool, params }` (con compatibilidad hacia atrás para `{ functionCall }`, `{ function_call }` y `{ tool, params }`) al completarse el bloque `"actions"`.
  - Modo passthrough automático si los primeros caracteres no corresponden a sintaxis JSON.
