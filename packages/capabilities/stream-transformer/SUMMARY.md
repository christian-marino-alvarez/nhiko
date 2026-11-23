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
- `SignalType.TRANSFORMED` = `"stream-transformer.transformed"`: Emite estrictamente 1 pulso vía `@onDispositionChanged('transformedEventId')` con `{ stream, speechStream, chatStream, streamId }` (sin promesas ni heurísticos de corte).
- `SignalType.INTENT` = `"stream-transformer.intent"`: Pulso emitido reactivamente al resolverse internamente `demux.intentPromise` (`{ purpose, context, workflowState?, state?, requirements? }`).
- `SignalType.ACTIONS` = `"stream-transformer.actions"`: Pulso emitido reactivamente al resolverse internamente `demux.actionsPromise` (`{ actions, streamId }`).
- `SignalType.ERROR` = `"stream-transformer.error"`: Notifica errores en el procesamiento del stream.

## Helper Functions & Web Streams
- `createJsonStreamDemux(sourceStream, signal, onComplete, options)`: Parser incremental en Web Streams (`options.expectIntent?: boolean`, `onComplete?: (reason: 'JSON_COMPLETE' | 'JSON_LOOP_ABORT') => void`) que despieza en tiempo real las respuestas estructuradas (`{ state, speech, requirements }`, `{ speech, state }` o `{ speech }`), descarta `intentPromise` (`null`) cuando el stream es abortado antes de completar (`streamAborted` por `AbortError`/`signal.aborted`), purga caracteres CJK/Hangul espurios en `speech` y `chat`, distinguiendo entre cierres limpios (`'JSON_COMPLETE'` únicamente al cerrar `}` raíz, cerrando `speechStream` al terminar `"speech"` sin cancelar anticipadamente el stream nativo antes de `}`) y abortos por bucle degenerado (`'JSON_LOOP_ABORT'` al superar `340`/`700` chars, repetición inline o `>= 32` espacios tras `speech`/`chat`):
  - `speechStream`: contenido oral limpio (desescapado y libre de CJK/Hangul) emitido inmediatamente a Piper VITS, cerrándose en cuanto finaliza el campo `"speech"` sin esperar al resto del stream.
  - `chatStream`: contenido visual en Markdown emitido hacia Document PiP / UI.
  - `actionsPromise`: array estructurado `ParsedStreamAction[]` resuelto y normalizado al formato nativo Gemini / WebMCP `{ name, args, callId?, tool, params }` al completarse `"actions"`.
  - `intentPromise`: objeto estructurado `ParsedStreamIntent | null` resuelto directamente desde `"state"` (`{ name, status, transition }`, donde `transition` es `stateName | null` distinto de `name`), incluyendo `'speak'` para que `Assistant` actualice su máquina de estados antes de filtrar la delegación a `Actions`.
  - Modo passthrough automático si los primeros caracteres no corresponden a sintaxis JSON.
