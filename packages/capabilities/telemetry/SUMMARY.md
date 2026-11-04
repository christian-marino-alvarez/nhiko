# Telemetry (`@nhiko/capability-telemetry`)

- **Kind**: Capability (`Capability<Body>`)
- **ID**: `telemetry`
- **Source Files**: `src/constants.mts`, `src/index.mts`, `src/schema.mts`, `src/types.mts`
- **AIM**: Interceptar, trazar y registrar en consola todas las señales y actividad de cada UCA y Capability en el bus reactivo

## Signal Contract (`SignalType`)
- `SignalType.OBSERVE` = `"telemetry.observe"`
- `SignalType.ACTIVITY` = `"telemetry.activity"`
- `SignalType.LIFECYCLE` = `"telemetry.lifecycle"`

## Disposition Inputs (`inputs`)
| Signal | Handler | DataType | Schema | Description |
| :--- | :--- | :--- | :--- | :--- |
| `SignalType.OBSERVE` | `handleObserve` | `DataType.EVENT` | `telemetryEventSchema` | Procesar señal explícita de observación de telemetría y actividad UCA |

## Disposition Outputs (`outputs`)
| Signal | DataType | Schema | Description |
| :--- | :--- | :--- | :--- |
| `SignalType.LIFECYCLE` | `DataType.EVENT` | `telemetryEventSchema` | Señal del ciclo de vida de una UCA o Capability observada en el bus |
| `SignalType.ACTIVITY` | `DataType.EVENT` | `telemetryEventSchema` | Actividad funcional u operativa emitida por una UCA o Capability |

## Body Schema (`bodySchema`) & Payload Schemas
- `id`: `z.string().min(1).optional()`
- `scope`: `z.string().optional()`
- `enabled`: `z.boolean().optional()`
- `logToConsole`: `z.boolean().optional()`
- `filter`: `z.array(z.string()).readonly().optional()`
- **Additional Schemas**: `signalSchema`, `telemetryEventSchema`

## Mandatory Invariants
- **1 Handler = 1 Pulse**: Every `handle*` method must emit at most one `this.pulse(...)` (or `this.updateDispositionBody(...)`, chaining the next pulse in `handleUpdated`).
- **Single Return**: Every method/function must have at most one `return` statement at the end.
