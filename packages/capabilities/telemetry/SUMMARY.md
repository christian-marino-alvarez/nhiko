# Telemetry (`@nhiko/capability-telemetry`)

- **Kind**: Capability (`Capability<Body>`)
- **ID**: `telemetry`
- **Package**: `@nhiko/capability-telemetry`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/base.mts`, `src/engine/index.mts`, `src/pages/index.mts`, `src/shard/index.mts`
- **Scopes**: Engine / Pages / Shard (`./engine`, `./pages`, `./shard`, `./constants`, `./types`, `./schema`)
- **Core Dependency**: `@christian-marino-alvarez/uca-core@^0.1.4`, `zod`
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

## Body Schema (`bodySchema`)
- `id`: `z.string().min(1).optional()`
- `scope`: `z.string().optional()`
- `enabled`: `z.boolean().optional()`
- `logToConsole`: `z.boolean().optional()`
- `filter`: `z.array(z.string()).readonly().optional()`

## Scopes
- **`./engine` (`EngineTelemetry`)**:
  - Inyecta `scope: 'engine'`. Usado en Service Worker y Offscreen.
- **`./pages` (`PagesTelemetry`)**:
  - Inyecta `scope: 'page'`. Usado en páginas de extensión (Onboarding, Setup, PiP).
- **`./shard` (`ShardTelemetry`)**:
  - Inyecta `scope: 'shard'`. Usado en content scripts inyectados en páginas web.

## Invariants & Defensas
- **Deduplicación estática**: Emplea `WeakSet<Signal> loggedSignals` para evitar logs redundantes cuando múltiples nodos comparten el EventTarget.
- **Filtrado con exclusiones (`!pattern`) y preservación de errores**: `isAllowedSignal` siempre deja pasar errores (`*.error` / `error`) y soporta prefijos `'!'` en `filter`; `DEFAULT_FILTER` suprime transporte repetitivo (`communication.changed`, `communication.set-completed`, `assistant.stream`, `speech-recognition.chunk`, `prompt-api.progress`, `assistant.progress`, `llm.status`).
- **Aislamiento de recursión**: Descarta señales propias (`source === this.id`), señales `telemetry.*` y mutaciones internas `Disposition-*`.
- **Formato CSS**: Aplica badges con paleta armónica de colores y emojis temáticos por dominio en `console.log`.

