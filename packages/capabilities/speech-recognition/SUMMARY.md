# SpeechRecognition (`@nhiko/capability-speech-recognition`)

- **Kind**: Capability (`Capability<Body>`)
- **ID**: `speech-recognition`
- **Source Files**: `src/constants.mts`, `src/index.mts`, `src/schema.mts`, `src/types.mts`
- **AIM**: Escuchar la voz del participante y producir un ReadableStream de transcripciones acumuladas y deltas en tiempo real mediante SpeechRecognition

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
| `SignalType.START` | `handleStart` | `DataType.START_PAYLOAD` | `startPayloadSchema` | Iniciar la escucha y el ReadableStream de transcripciones y deltas en tiempo real en el ámbito Offscreen |
| `SignalType.STOP` | `handleStop` | `DataType.STOP_PAYLOAD` | `stopPayloadSchema` | Detener o abortar la escucha de voz del participante |

## Disposition Outputs (`outputs`)
| Signal | DataType | Schema | Description |
| :--- | :--- | :--- | :--- |
| `SignalType.STARTED` | `DataType.STATUS_PAYLOAD` | `statusPayloadSchema` | Confirmación de que el micrófono está activo junto con el ReadableStream<TranscriptDelta> de deltas de voz |
| `SignalType.TRANSCRIPT` | `DataType.TRANSCRIPT_PAYLOAD` | `transcriptPayloadSchema` | Delta compacta por frase/cláusula estabilizada (`isLast: false`, mínimo 4 palabras o pausa/cláusula de 450ms reteniendo la última palabra en curso) o cierre de intervención (`isLast: true`) de la voz del participante |
| `SignalType.STOPPED` | `DataType.STATUS_PAYLOAD` | `statusPayloadSchema` | Confirmación de que la escucha de voz se ha detenido |
| `SignalType.ERROR` | `DataType.ERROR_PAYLOAD` | `errorPayloadSchema` | Error emitido por SpeechRecognition durante la escucha |

## Body Schema (`bodySchema`) & Payload Schemas
- `id`: `z.string().optional()`
- `context`: `z.string().optional()`
- `lang`: `z.string().optional()`
- `continuous`: `z.boolean().optional()`
- `interimResults`: `z.boolean().optional()`
- **Additional Schemas**: `startPayloadSchema`, `stopPayloadSchema`, `transcriptDeltaSchema`, `transcriptPayloadSchema`, `statusPayloadSchema`, `errorPayloadSchema`
- **Additional Types (`src/types.mts`)**: `SpeechRecognitionAlternativeLike`, `SpeechRecognitionResultLike`, `SpeechRecognitionEventLike`, `SpeechRecognitionErrorEventLike`, `NativeSpeechRecognitionInstance`, `NativeSpeechRecognitionConstructor`, `SpeechRecognitionStartOptions`, `ActiveRecognitionOptions`, `TurnItemResult`, `RecognitionStreamChunk`, `DeltaTransformState`, `TurnCandidateSnapshot`, `UncommittedPhraseEvaluation`

## Mandatory Invariants
- **1 Handler = 1 Pulse**: Every `handle*` method must emit at most one `this.pulse(...)` (or `this.updateDispositionBody(...)`, chaining the next pulse in `handleUpdated`).
- **Single Return**: Every method/function must have at most one `return` statement at the end.
