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
- `SignalType.TRANSFORMED` = `"stream-transformer.transformed"`: Emite estrictamente 1 pulso (`1 Handler = 1 Pulso`, sin `updateDisposition` dual) con el `ReadableStream<string>` continuo de deltas directos leídos del stream nativo del LLM (sin heurísticos de `startsWith` ni cortes por `hasRepetitionLoop`), junto con la demultiplexación incremental `{ stream, speechStream, chatStream, actions, intent, streamId }`.
- `SignalType.ERROR` = `"stream-transformer.error"`: Notifica errores en el procesamiento del stream.

## Helper Functions & Web Streams
- `createJsonStreamDemux(sourceStream, signal, onComplete)`: Parser incremental en Web Streams que despieza en tiempo real las respuestas estructuradas (`{ speech, chat, navigation_intent }` o `{ speech, chat, actions }`), purgando además caracteres CJK/Hangul espurios en `speech` y `chat`, protegiendo con tope de longitud y detección de bucle repetitivo dentro de `speech` (`900` chars) y `chat` (`700` chars), y cerrando limpiamente el stream al completarse el objeto JSON raíz (`rootBraceDepth <= 0`) o detectarse bucles de saltos de línea/espacios tras `chat` (`>= 32` chars) para liberar de inmediato `StreamTransformer`, `LlmUca` (`READY`) y `PromptApi`:
  - `speechStream`: contenido oral limpio (desescapado y libre de CJK/Hangul) emitido inmediatamente a Piper VITS, cerrándose en cuanto finaliza el campo `"speech"` sin esperar al resto del stream.
  - `chatStream`: contenido visual en Markdown emitido hacia Document PiP / UI.
  - `actionsPromise`: array estructurado `ParsedStreamAction[]` resuelto y normalizado al formato nativo Gemini / WebMCP `{ name, args, callId?, tool, params }` al completarse `"actions"`.
  - `intentPromise`: objeto estructurado `ParsedStreamIntent | null` (`{ proposito, intencion, context }` o `null`) resuelto al completarse el campo `"navigation_intent"` (o `"intent"` retrocompatible) y el cierre del JSON del asistente.
  - Modo passthrough automático si los primeros caracteres no corresponden a sintaxis JSON.
