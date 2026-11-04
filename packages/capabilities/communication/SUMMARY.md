# Communication (`@nhiko/capability-communication`)

- **Kind**: Capability (`Capability<Body>`)
- **ID**: `communication`
- **Source Files**: `src/constants.mts`, `src/index.mts`, `src/schema.mts`, `src/types.mts`
- **AIM**: Gestionar la comunicación reactiva entre ámbitos (Engine, Offscreen, Page y Shard) mediante Session Storage con claves por evento (signal::<EVENT_NAME>) sin decoradores

## Signal Contract (`SignalType`)
- `SignalType.SET` = `"communication.set"`
- `SignalType.SET_COMPLETED` = `"communication.set-completed"`
- `SignalType.GET` = `"communication.get"`
- `SignalType.CHANGED` = `"communication.changed"`

## Disposition Inputs (`inputs`)
| Signal | Handler | DataType | Schema | Description |
| :--- | :--- | :--- | :--- | :--- |
| `SignalType.SET` | `handleSet` | `DataType.SET_PAYLOAD` | `setPayloadSchema` | Persistir una señal por clave signal::<EVENT_NAME> en Session Storage para notificar a otros ámbitos |
| `SignalType.GET` | `handleGet` | `DataType.GET_PAYLOAD` | `getPayloadSchema` | Consultar en Session Storage el valor actual de uno o varios eventos signal::<EVENT_NAME> y emitir communication.changed si existen |

## Disposition Outputs (`outputs`)
| Signal | DataType | Schema | Description |
| :--- | :--- | :--- | :--- |
| `SignalType.SET_COMPLETED` | `DataType.CHANGED_PAYLOAD` | `changedPayloadSchema` | Confirmación de que la señal signal::<EVENT_NAME> se ha persistido en Session Storage desde este ámbito |
| `SignalType.CHANGED` | `DataType.CHANGED_PAYLOAD` | `changedPayloadSchema` | Notificación reactiva emitida cuando otro ámbito actualiza o ya ha publicado una clave signal::<EVENT_NAME> en Session Storage |

## Body Schema (`bodySchema`) & Payload Schemas
- `id`: `z.string().optional()`
- `namespace`: `z.string().optional()`
- `events`: `z.array(z.string().min(1)).readonly().optional()`
- **Additional Schemas**: `setPayloadSchema`, `getPayloadSchema`, `changedPayloadSchema`

## Mandatory Invariants
- **1 Handler = 1 Pulse**: Every `handle*` method must emit at most one `this.pulse(...)` (or `this.updateDispositionBody(...)`, chaining the next pulse in `handleUpdated`).
- **Single Return**: Every method/function must have at most one `return` statement at the end.

