# Prompt (`@nhiko/capability-prompt`)

- **Kind**: Capability (`Capability<Body>`)
- **ID**: `prompt`
- **Source Files**: `src/constants.mts`, `src/index.mts`, `src/schema.mts`, `src/types.mts`
- **AIM**: Ejecutar inferencia estructurada local sobre Chrome Built-in AI (Prompt API / LanguageModel) validando el contrato con JSON Schema y Zod.

## Signal Contract (`SignalType`)
- `SignalType.PREPARE` = `"prompt.prepare"`
- `SignalType.PROGRESS` = `"prompt.progress"`
- `SignalType.INFER` = `"prompt.infer"`
- `SignalType.INFERRED` = `"prompt.inferred"`
- `SignalType.STREAM` = `"prompt.stream"`
- `SignalType.STREAMED` = `"prompt.streamed"`
- `SignalType.FIRST_CHUNK` = `"prompt.first-chunk"`
- `SignalType.ABORT` = `"prompt.abort"`
- `SignalType.AVAILABILITY` = `"prompt.availability"`
- `SignalType.ERROR` = `"prompt.error"`

## Disposition Inputs (`inputs`)
| Signal | Handler | DataType | Schema | Description |
| :--- | :--- | :--- | :--- | :--- |
| `SignalType.PREPARE` | `handlePrepare` | `DataType.PREPARE_PAYLOAD` | `preparePayloadSchema` | Verificar la disponibilidad del modelo local LanguageModel, iniciar su descarga/preparación y emitir el progreso (0..100%) |
| `SignalType.INFER` | `handleInfer` | `DataType.INFER_PAYLOAD` | `inferPayloadSchema` | Ejecutar inferencia estructurada local con Chrome Built-in AI (Prompt API) |
| `SignalType.STREAM` | `handleStream` | `DataType.INFER_PAYLOAD` | `inferPayloadSchema` | Si recibe `stream: ReadableStream<PromptDeltaChunk>` (`{ delta, accumulated, isLast }`), lo consume chunk a chunk: `isLast: false` → `session.append` (prefill KV-cache), `isLast: true` → `promptStreaming` con `userText` completo. Sin `stream`, mantiene el modo por señal (`isLast: false` append / `isLast: true` request) |
| `SignalType.ABORT` | `handleAbort` | `DataType.ABORT_PAYLOAD` | `abortPayloadSchema` | Abortar la petición de inferencia activa |

## Disposition Outputs (`outputs`)
| Signal | DataType | Schema | Description |
| :--- | :--- | :--- | :--- |
| `SignalType.PROGRESS` | `DataType.PROGRESS_RESULT` | `progressResultSchema` | Progreso porcentual (0..100%) de descarga y preparación del modelo local LanguageModel |
| `SignalType.INFERRED` | `DataType.INFER_RESULT` | `inferResultSchema` | Resultado de inferencia validado frente al esquema de salida |
| `SignalType.STREAMED` | `DataType.STREAM_RESULT` | `streamResultSchema` | ReadableStream<string> de deltas JSON emitidos por la Prompt API en tiempo real |
| `SignalType.FIRST_CHUNK` | `DataType.FIRST_CHUNK_RESULT` | `firstChunkResultSchema` | Métrica de tiempo hasta el primer chunk (TTFT) y primer delta recibido en streaming desde LanguageModel |
| `SignalType.AVAILABILITY` | `DataType.AVAILABILITY_RESULT` | `availabilityResultSchema` | Estado de disponibilidad del modelo local LanguageModel en el navegador |
| `SignalType.ERROR` | `DataType.ERROR` | `errorPayloadSchema` | Error de disponibilidad, ejecución o validación de esquema en Prompt API |

## Body Schema (`bodySchema`) & Payload Schemas
- `id`: `z.string().optional()`
- `language`: `z.string().optional()`
- `imagination`: `z.number().optional()`
- `systemInstruction`: `z.string().optional()`
- **Additional Schemas**: `jsonSchema`, `contractSchema` (includes `purpose`, `personality`, `intention`, `goal`, `limits`, `imagination`, `outputSchema`, `context`, `systemInstruction`), `promptDeltaChunkSchema` (`{ delta, accumulated, isLast }`), `inferPayloadSchema` (supports `delta`, `accumulated`, `isLast`, `stream`), `streamMetricsSchema`, `firstChunkResultSchema`, `inferResultSchema`, `streamResultSchema`, `abortPayloadSchema`, `preparePayloadSchema`, `progressResultSchema`, `availabilityResultSchema`, `errorPayloadSchema`

## Mandatory Invariants
- **1 Handler = 1 Pulse**: Every `handle*` method must emit at most one `this.pulse(...)` (or `this.updateDispositionBody(...)`, chaining the next pulse in `handleUpdated`).
- **Single Return**: Every method/function must have at most one `return` statement at the end.
