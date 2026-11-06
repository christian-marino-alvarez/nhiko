# SpeechRecognition (`@nhiko/capability-speech-recognition`)

- **Kind**: Capability (`Capability<Body>`)
- **ID**: `speech-recognition`
- **Source Files**: `src/constants.mts`, `src/index.mts`, `src/schema.mts`, `src/types.mts`
- **AIM**: Escuchar la voz del participante y producir un ReadableStream de deltas estables en tiempo real mediante SpeechRecognition

## Signal Contract (`SignalType`)
- `SignalType.START` = `"speech-recognition.start"`
- `SignalType.STOP` = `"speech-recognition.stop"`
- `SignalType.STARTED` = `"speech-recognition.started"`
- `SignalType.STOPPED` = `"speech-recognition.stopped"`
- `SignalType.TRANSCRIPT` = `"speech-recognition.transcript"`
- `SignalType.ERROR` = `"speech-recognition.error"`

## Disposition Inputs (`inputs`)
| Signal | Handler | DataType | Schema | Description |
| :--- | :--- | :--- | :--- | :--- |
| `SignalType.START` | `handleStart` | `DataType.START_PAYLOAD` | `startPayloadSchema` | Crear y compartir mediante pulse el ReadableStream de deltas estables de voz en el ámbito Offscreen |
| `SignalType.STOP` | `handleStop` | `DataType.STOP_PAYLOAD` | `stopPayloadSchema` | Detener o abortar la escucha de voz del participante |

## Disposition Outputs (`outputs`)
| Signal | DataType | Schema | Description |
| :--- | :--- | :--- | :--- |
| `SignalType.STARTED` | `DataType.STATUS_PAYLOAD` | `statusPayloadSchema` | Confirmación de inicio junto con el `ReadableStream<TranscriptDelta>` de deltas estables de voz |
| `SignalType.TRANSCRIPT` | `DataType.TRANSCRIPT_PAYLOAD` | `transcriptPayloadSchema` | Chunk de delta estable (`{ kind: 'delta', text, timestamp, owner: 'user' }`) |
| `SignalType.STOPPED` | `DataType.STATUS_PAYLOAD` | `statusPayloadSchema` | Confirmación de que la escucha de voz se ha detenido |
| `SignalType.ERROR` | `DataType.ERROR_PAYLOAD` | `errorPayloadSchema` | Error emitido por SpeechRecognition durante la escucha |

## Body Schema (`bodySchema`) & Payload Schemas
- `id`: `z.string().optional()`
- `context`: `z.string().optional()`
- `lang`: `z.string().optional()`
- `continuous`: `z.boolean().optional()`
- `interimResults`: `z.boolean().optional()`
- **`transcriptDeltaSchema`**: `z.object({ kind: z.literal('delta'), text: z.string(), timestamp: z.number(), owner: z.literal('user') })`
- **Additional Schemas**: `startPayloadSchema`, `stopPayloadSchema`, `transcriptPayloadSchema`, `statusPayloadSchema`, `errorPayloadSchema`

## Mandatory Invariants
- **Zero Class Instance Variables**: `SpeechRecognition` stores zero instance fields; all accumulation state (`previousInterimWords`, `latestInterimWords`, `emittedInterimWordCount`) lives inside the `TransformStream` closure in `createDeltaTransformStream()` using incremental LocalAgreement-2 ($O(\Delta w)$).
- **1 Handler = 1 Pulse**: Every `handle*` method emits at most one `this.pulse(...)`.
- **Single Return**: Every method/function has at most one `return` statement at the end.
