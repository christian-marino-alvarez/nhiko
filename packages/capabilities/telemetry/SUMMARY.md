# Telemetry (`@nhiko/capability-telemetry`)

- **Kind**: Capability (`Capability<Body>`)
- **ID**: `telemetry`
- **Package**: `@nhiko/capability-telemetry`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/funnel-tracker.mts`, `src/base.mts`, `src/engine/index.mts`, `src/pages/index.mts`
- **Scopes**: Engine / Pages (`./engine`, `./pages`, `./constants`, `./types`, `./schema`)
- **Core Dependency**: `@christian-marino-alvarez/uca-core@^0.1.5`, `zod`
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
- **Formato CSS y previews inline en consola**: Aplica badges con paleta armónica de colores y emojis temáticos por dominio en `console.log`, añadiendo resúmenes inline compactados (`TELEMETRY_INLINE_PREVIEW_MAX_CHARS = 600`) en la línea de cabecera para `TELEMETRY_INLINE_PREVIEW_SIGNALS` (`llm.response`, `llm.fields`, `llm.item`, `brain.completed`, `voice.spoken`, `prefrontal.speak`, `prefrontal.aim-updated`) y errores (`*.error`), formateando `llm.item` de forma agnóstica (`key[index]`, `tool`, `aim`, o resumen seguro de claves/escalares sin URLs/`imageDataUrl`/`actionHash`), omitiendo siempre `imageDataUrl` y `actionHash` en `brain.completed` y dejando intacto sin texto/PII el tracking GA4 en `funnel-tracker.mts`.
- **Funnel GA4 pasivo (`funnel-tracker.mts`)**: Cuando `__NHIKO_TRACKING_BUILD_CONFIG__` tiene `endpoint` y `token` (`NHIKO_TRACKING_ENDPOINT` + `NHIKO_TRACKING_TOKEN_MV3` en `scripts/build.mjs`), mapea pasivamente las señales del bus al embudo de cada petición (`nhiko_req_received` → `nhiko_req_routed` → `nhiko_req_planned` → `nhiko_req_confirmation` → `nhiko_req_step_executed` → `nhiko_req_completed`/`nhiko_req_failed`/`nhiko_req_cancelled` + `kind: "error"`) correlacionadas por `request_id` y `step_index`, soportando planes en lote (`task-planner.commit`) y en streaming (`task-planner.enqueue`, emitiendo `nhiko_req_planned` exactamente una vez por `taskId` mediante `FunnelCursor.plannedTaskId` reiniciado en `resetFunnelCursor()`), extrayendo únicamente `hostname` sin PII ni textos libres y enviando lotes (máx. 10 eventos / 10 s, estado en `WeakMap`) a `POST /trackEvents` con `surface` diferenciado (`extension_offscreen` / `extension_engine` / `extension_pages`).

