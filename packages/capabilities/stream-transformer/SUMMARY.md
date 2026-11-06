# StreamTransformer (`@nhiko/capability-stream-transformer`)

- **Kind**: Capability (`Capability<Body>`)
- **ID**: `stream-transformer`
- **Source Files**: `src/constants.mts`, `src/index.mts`, `src/parser.mts`, `src/recovery.mts`, `src/resource.mts`, `src/schema.mts`, `src/stream.mts`, `src/types.mts`
- **AIM**: Transform text streams into ordered schema-validated objects chunk by chunk, retaining failed validation until recovery resolves

## Signal Contract (`SignalType`)
- `SignalType.TRANSFORM` = `"stream-transformer.transform"`
- `SignalType.REPAIR` = `"stream-transformer.repair"`
- `SignalType.CANCEL` = `"stream-transformer.cancel"`
- `SignalType.TRANSFORMED` = `"stream-transformer.transformed"`
- `SignalType.CHUNK` = `"stream-transformer.chunk"`
- `SignalType.COMPLETE` = `"stream-transformer.complete"`
- `SignalType.RECOVER` = `"stream-transformer.recover"`
- `SignalType.ERROR` = `"stream-transformer.error"`

## Disposition Inputs (`inputs`)
| Signal | Handler | DataType | Schema | Description |
| :--- | :--- | :--- | :--- | :--- |
| `SignalType.TRANSFORM` | `handleTransformSignal` | `DataType.TRANSFORM_PAYLOAD` | `transformPayloadSchema` | Transformar un ReadableStream<string> JSON en objetos validados progresivamente chunk a chunk según el schema definido por la UCA que la inerva |
| `SignalType.REPAIR` | `handleRepairSignal` | `DataType.RESPONSE` | `repairPayloadSchema` | Aplicar un stream de reparación a una entrada pendiente de validación |
| `SignalType.CANCEL` | `handleCancelSignal` | `DataType.CANCELLATION` | `cancelPayloadSchema` | Cancelar la sesión activa de transformación de stream |

## Disposition Outputs (`outputs`)
| Signal | DataType | Schema | Description |
| :--- | :--- | :--- | :--- |
| `SignalType.TRANSFORMED` | `DataType.TRANSFORM_RESULT` | `transformResultSchema` | ReadableStream de chunks ya formateados y validados según el schema de la UCA |
| `SignalType.CHUNK` | `DataType.CHUNK_RESULT` | `chunkResultSchema` | Chunk individual validado emitido durante la transformación |
| `SignalType.COMPLETE` | `DataType.COMPLETE_RESULT` | `completeResultSchema` | Resultado completo al finalizar el stream transformado |
| `SignalType.RECOVER` | `DataType.RECOVERY_REQUEST` | `recoveryRequestSchema` | Solicitud de autorreparación cuando un fragmento falla la validación del schema |
| `SignalType.ERROR` | `DataType.UNKNOWN` | `errorResultSchema` | Error emitido durante el parseo o validación del stream |

## Body Schema (`bodySchema`) & Payload Schemas
- `schema`: `z.instanceof(z.ZodType).optional()` (Schema definido por la UCA que inerva `StreamTransformer`, soporta `z.ZodObject` validando cada entrada en `Mode.ENTRIES` contra `schema.shape[key]`)
- `silent`: `z.boolean().optional()`
- **Additional Schemas**: `modeSchema`, `identitySchema`, `transformPayloadSchema`, `transformResultSchema`, `chunkResultSchema`, `completeResultSchema`, `recoveryRequestSchema`, `repairPayloadSchema`, `cancelPayloadSchema`, `errorResultSchema`

## Mandatory Invariants
- **1 Handler = 1 Pulse**: Every `handle*` method must emit at most one `this.pulse(...)` (or `this.updateDispositionBody(...)`, chaining the next pulse in `handleUpdated`).
- **Single Return**: Every method/function must have at most one `return` statement at the end.

