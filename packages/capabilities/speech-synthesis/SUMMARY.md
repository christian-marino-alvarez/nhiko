# SpeechSynthesis (`@nhiko/capability-speech-synthesis`)

- **Kind**: Capability (`Capability<Body>`)
- **ID**: `speech-synthesis`
- **Source Files**: `src/constants.mts`, `src/index.mts`, `src/schema.mts`, `src/types.mts`, `src/vendor/ort-wasm.mjs`, `src/vendor/piper-phonemize.mjs`
- **AIM**: Sintetizar la voz de Nhiko en tiempo real consumiendo un ReadableStream de texto o locuciones directas mediante Piper VITS Neural ONNX (Opción 2) con respaldo automático en las voces neurales de Google Chrome (Opción 1)

## Signal Contract (`SignalType`)
- `SignalType.PREPARE` = `"speech-synthesis.prepare"`
- `SignalType.READY` = `"speech-synthesis.ready"`
- `SignalType.SPEAK` = `"speech-synthesis.speak"`
- `SignalType.STREAM` = `"speech-synthesis.stream"`
- `SignalType.STOP` = `"speech-synthesis.stop"`
- `SignalType.STARTED` = `"speech-synthesis.started"`
- `SignalType.SPOKEN` = `"speech-synthesis.spoken"`
- `SignalType.STOPPED` = `"speech-synthesis.stopped"`
- `SignalType.ERROR` = `"speech-synthesis.error"`

## Disposition Inputs (`inputs`)
| Signal | Handler | DataType | Schema | Description |
| :--- | :--- | :--- | :--- | :--- |
| `SignalType.PREPARE` | `handlePrepare` | `DataType.PREPARE_PAYLOAD` | `preparePayloadSchema` | Precalentar y verificar el modelo neural Piper VITS ONNX en RAM o habilitar el fallback avanzado de Google Chrome antes de permitir la entrada en sesión |
| `SignalType.SPEAK` | `handleSpeak` | `DataType.SPEAK_PAYLOAD` | `speakPayloadSchema` | Sintetizar y pronunciar una locución de texto mediante Piper VITS Neural ONNX (`length_scale = 0.96`, `noise_w = 0.78`, entonación expresiva `!` preservada) con respaldo automático en las voces neurales de Google Chrome |
| `SignalType.STREAM` | `handleStream` | `DataType.STREAM_PAYLOAD` | `streamPayloadSchema` | Consumir un ReadableStream<string> de deltas de texto, pre-sintetizar las frases en paralelo (pipelining lookahead) mediante TransformStream y pronunciarlas sin pausas de inferencia |
| `SignalType.STOP` | `handleStop` | `DataType.STOP_PAYLOAD` | `stopPayloadSchema` | Detener y cancelar inmediatamente cualquier locución activa |

## Disposition Outputs (`outputs`)
| Signal | DataType | Schema | Description |
| :--- | :--- | :--- | :--- |
| `SignalType.READY` | `DataType.READY_PAYLOAD` | `readyPayloadSchema` | Confirmación de que el motor de síntesis de voz (Piper VITS ONNX o fallback avanzado de Google Chrome) está cargado y listo para entrar en sesión |
| `SignalType.STARTED` | `DataType.STATUS_PAYLOAD` | `statusPayloadSchema` | Confirmación de que Nhiko ha comenzado a hablar |
| `SignalType.SPOKEN` | `DataType.STATUS_PAYLOAD` | `statusPayloadSchema` | Confirmación de que Nhiko ha finalizado la locución completa del texto o del stream |
| `SignalType.STOPPED` | `DataType.STATUS_PAYLOAD` | `statusPayloadSchema` | Confirmación de que la locución ha sido detenida |
| `SignalType.ERROR` | `DataType.ERROR_PAYLOAD` | `errorPayloadSchema` | Error emitido por SpeechSynthesis durante la locución |

## Body Schema (`bodySchema`) & Payload Schemas
- `id`: `z.string().optional()`
- `context`: `z.string().optional()`
- `lang`: `z.string().optional()`
- `rate`: `z.number().positive().optional()`
- `pitch`: `z.number().nonnegative().optional()`
- `volume`: `z.number().min(0).max(1).optional()`
- **Additional Schemas**: `preparePayloadSchema`, `readyPayloadSchema`, `speakPayloadSchema`, `streamPayloadSchema`, `stopPayloadSchema`, `statusPayloadSchema`, `errorPayloadSchema`

## Mandatory Invariants
- **1 Handler = 1 Pulse**: Every `handle*` method must emit at most one `this.pulse(...)` (or `this.updateDispositionBody(...)`, chaining the next pulse in `handleUpdated`).
- **Single Return**: Every method/function must have at most one `return` statement at the end.

