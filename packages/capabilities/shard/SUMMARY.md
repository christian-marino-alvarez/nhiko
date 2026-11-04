# Shard (`@nhiko/capability-shard`)

- **Kind**: Capability (`Capability<Body>`)
- **ID**: `shard`
- **Source Files**: `src/constants.mts`, `src/index.mts`, `src/schema.mts`, `src/types.mts`
- **AIM**: Inyectar y gestionar el ciclo de vida del ámbito Shard (Content Script) con aislamiento Shadow DOM.

## Signal Contract (`SignalType`)
- `SignalType.MOUNT` = `"shard.mount"`
- `SignalType.MOUNTED` = `"shard.mounted"`

## Disposition Inputs (`inputs`)
| Signal | Handler | DataType | Schema | Description |
| :--- | :--- | :--- | :--- | :--- |
| `SignalType.MOUNT` | `handleMount` | `DataType.MOUNT_PAYLOAD` | `mountPayloadSchema` | Inyectar y gestionar el ciclo de vida del ámbito Shard (Content Script) con aislamiento Shadow DOM. |

## Disposition Outputs (`outputs`)
| Signal | DataType | Schema | Description |
| :--- | :--- | :--- | :--- |
| `SignalType.MOUNTED` | `DataType.BODY` | `bodySchema` | Inyectar y gestionar el ciclo de vida del ámbito Shard (Content Script) con aislamiento Shadow DOM. |

## Body Schema (`bodySchema`) & Payload Schemas
- `id`: `z.string().optional()`
- `namespace`: `z.string().optional()`
- `attribute`: `z.string().optional()`
- `status`: `z.string().optional()`
- **Additional Schemas**: `mountPayloadSchema`

## Mandatory Invariants
- **1 Handler = 1 Pulse**: Every `handle*` method must emit at most one `this.pulse(...)` (or `this.updateDispositionBody(...)`, chaining the next pulse in `handleUpdated`).
- **Single Return**: Every method/function must have at most one `return` statement at the end.
