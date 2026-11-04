# StreamTransformer (`@nhiko/capability-stream-transformer`)

- **Kind**: Capability (`Capability<Body>`)
- **ID**: `stream-transformer`
- **Source Files**: `src/constants.mts`, `src/index.mts`, `src/parser.mts`, `src/recovery.mts`, `src/resource.mts`, `src/stream.mts`, `src/types.mts`
- **AIM**: Transform text into ordered objects, retaining failed validation until recovery resolves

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
| `SignalType.TRANSFORM` | `handleTransformSignal` | `DataType.TRANSFORM_PAYLOAD` | `` |  |
| `SignalType.REPAIR` | `handleRepairSignal` | `DataType.RESPONSE` | `` |  |
| `SignalType.CANCEL` | `handleCancelSignal` | `DataType.CANCELLATION` | `` |  |

## Disposition Outputs (`outputs`)
| Signal | DataType | Schema | Description |
| :--- | :--- | :--- | :--- |
| `SignalType.TRANSFORMED` | `DataType.TRANSFORM_RESULT` | `` |  |
| `SignalType.CHUNK` | `DataType.CHUNK_RESULT` | `` |  |
| `SignalType.COMPLETE` | `DataType.COMPLETE_RESULT` | `` |  |
| `SignalType.RECOVER` | `DataType.RECOVERY_REQUEST` | `` |  |
| `SignalType.ERROR` | `DataType.UNKNOWN` | `` |  |

## Body Schema (`bodySchema`) & Payload Schemas
- No `bodySchema` fields extracted.

## Mandatory Invariants
- **1 Handler = 1 Pulse**: Every `handle*` method must emit at most one `this.pulse(...)` (or `this.updateDispositionBody(...)`, chaining the next pulse in `handleUpdated`).
- **Single Return**: Every method/function must have at most one `return` statement at the end.
