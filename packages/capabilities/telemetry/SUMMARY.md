# Telemetry (`@nhiko/capability-telemetry`)

- **Kind**: Capability (`Capability<Body>`)
- **ID**: `telemetry`
- **Package**: `@nhiko/capability-telemetry`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/log-buffer.mts`, `src/funnel-tracker.mts`, `src/base.mts`, `src/engine/index.mts`, `src/pages/index.mts`
- **Scopes**: Engine / Pages (`./engine`, `./pages`, `./log-buffer`, `./constants`, `./types`, `./schema`)
- **Core Dependency**: `@christian-marino-alvarez/uca-core@^0.1.5`, `@nhiko/capability-communication`, `zod`
- **AIM**: Interceptar, trazar, registrar en consola y persistir en un ring buffer de texto plano cross-context todas las señales y actividad de cada UCA y Capability en el bus reactivo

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

## Body Schema (`bodySchema`) & Log Schemas (`schema.mts` / `types.mts`)
- `id`: `z.string().min(1).optional()`
- `scope`: `z.string().optional()`
- `enabled`: `z.boolean().optional()`
- `logToConsole`: `z.boolean().optional()`
- `filter`: `z.array(z.string()).readonly().optional()`
- `telemetryLogEntrySchema` (`TelemetryLogEntry`): `{ ts: number, seq: number, scope: string, line: string }`
- `telemetryLogBucketSchema` (`TelemetryLogBucket`): `{ scope: string, entries: TelemetryLogEntry[], updatedAt: number }`

## Scopes & Exports
- **`./engine` (`EngineTelemetry`)**:
  - Inyecta `scope: 'engine'` (o `'offscreen'` cuando `typeof document !== 'undefined'`). Usado en Service Worker y Offscreen.
  - Sobrescribe `persistScopeLogs(event, value)` llamando a `writeSignal(event, value, this.id)` desde `@nhiko/capability-communication/engine` (nunca `./engine/offscreen`).
- **`./pages` (`PagesTelemetry`)**:
  - Inyecta `scope: 'page'`. Usado en páginas de extensión (Onboarding, Setup, PiP, Workspace).
  - Sobrescribe `persistScopeLogs(event, value)` llamando a `writeSignal(event, value, this.id)` desde `@nhiko/capability-communication/pages`.
- **`./log-buffer` (`src/log-buffer.mts`)**:
  - Módulo 100 % agnóstico de transporte (cero imports de `@nhiko/capability-communication/*`, cero fugas de scope MV3, consumido por `BaseTelemetry` y por UCAs `./pages` como `WorkspaceAppUca`):
    - `formatPlainLogLine(event, icon, header)`: genera `HH:MM:SS.mmm  [${scope}] ${sourceKind}: ${source} ${icon} ${header}` sin marcadores `%c`, colapsando saltos de línea a espacios, redactando `imageDataUrl`, URIs `data:image/...` y `actionHash`, y limitando a `TELEMETRY_LOG_MAX_LINE_CHARS` (`900`).
    - `appendLogEntry(owner, scope, ts, line, persist)`: mantiene ring buffer en `WeakMap<object, LogBufferRuntime>` (`{ dirty, seq, entries, timer }`) con tope `TELEMETRY_LOG_MAX_ENTRIES_PER_SCOPE` (`500`) y debounce `TELEMETRY_LOG_FLUSH_DEBOUNCE_MS` (`400 ms`) escribiendo `telemetry.logs.<scope>` (`TELEMETRY_LOG_EVENT_PREFIX`) solo si `dirty`, absorbiendo errores asíncronos.
    - `flushAndClearLogBuffer(owner, scope, persist?)`: cancela el timer pendiente, persiste solo cuando `rt.dirty && rt.entries.length > 0 && persist` (evitando sobrescribir storage con un buffer vacío/limpio durante `innervate()` inicial) y elimina la entrada del `WeakMap`.
    - `collectPlainTelemetryLogs(sessionEntries, clearedAt = 0)`: escanea claves con prefijo `TELEMETRY_LOG_STORAGE_KEY_PREFIX` (`'signal::telemetry.logs.'`), desenvuelve `StoredSignalEnvelope` (`.value` o bucket directo), filtra estrictamente `entry.ts > clearedAt`, ordena cronológicamente por `(ts, seq, scope)` y une con `'\n'`.

## Invariants & Defensas
- **Deduplicación estática**: Emplea `WeakSet<Signal> loggedSignals` para evitar logs redundantes cuando múltiples nodos comparten el EventTarget.
- **Filtrado con exclusiones (`!pattern`), anti-bucle y preservación de errores**: `isAllowedSignal` siempre deja pasar errores (`*.error` / `error`) y soporta prefijos `'!'` en `filter`; `DEFAULT_FILTER` suprime transporte repetitivo (`communication.changed`, `communication.set-completed`, `assistant.stream`, `speech-recognition.chunk`, `prompt-api.progress`, `assistant.progress`, `llm.status`). Además, `react()` suprime explícitamente `communication.changed` y `communication.set-completed` cuyo `event`/`key` comience por `TELEMETRY_LOG_EVENT_PREFIX` (`'telemetry.logs.'`) o `TELEMETRY_LOG_STORAGE_KEY_PREFIX` incluso cuando el llamador sobrescriba `DEFAULT_FILTER`.
- **Ciclo de vida limpio (`denervate()` + `onDenervated()`)**: `BaseTelemetry` implementa tanto `public override denervate()` (ejecutando flush antes de `super.denervate()`) como `protected override onDenervated()` para garantizar la cancelación de timers y flush de buffers sucios de telemetría GA4 y del ring buffer de logs sin colgar tests ni perder la última traza.
- **Compatibilidad de subclases (`persistScopeLogs`)**: `BaseTelemetry.persistScopeLogs` ofrece un no-op por defecto (`Promise.resolve()`), manteniendo compatibilidad con subclases directas mientras `EngineTelemetry` y `PagesTelemetry` conectan `writeSignal`.
- **Vista compartida `buildConsoleEventView(event)`**: `logEventToConsole` y `emitRecordedEvent` reutilizan el mismo descriptor visual (`icon`, `header`, estilos y payload), alimentando tanto `console.log` con `%c` como `formatPlainLogLine` en texto plano.
- **Constantes de almacenamiento de logs (`constants.mts`)**: `TELEMETRY_LOG_EVENT_PREFIX = 'telemetry.logs.'`, `TELEMETRY_LOG_STORAGE_KEY_PREFIX = 'signal::telemetry.logs.'`, `TELEMETRY_LOG_CLEARED_AT_STORAGE_KEY = 'nhiko:telemetry:logs-cleared-at'`, `TELEMETRY_LOG_MAX_ENTRIES_PER_SCOPE = 500`, `TELEMETRY_LOG_FLUSH_DEBOUNCE_MS = 400`, `TELEMETRY_LOG_MAX_LINE_CHARS = 900`.
- **Formato CSS y previews inline en consola**: Aplica badges con paleta armónica de colores y emojis temáticos por dominio en `console.log`, añadiendo resúmenes inline compactados (`TELEMETRY_INLINE_PREVIEW_MAX_CHARS = 600`) en la línea de cabecera para `TELEMETRY_INLINE_PREVIEW_SIGNALS` (`llm.response`, `llm.fields` priorizando `brainAim` antes de `brain` opcional + `pipMode`/`speech`, `llm.item`, `firebase-ai.inferred`, `firebase-ai.usage` con `model=<model> src=<inferenceSource> ms=<durationMs> [vision=true] tokens=<in>in(<cached>c)/<think>think/<out>out`, `brain.completed`, `voice.spoken`, `thalamus.speak`, `thalamus.aim-updated`, `embeddings.ready` con `backend=`/`model=`/`dim=`/`fallback=`, `embeddings.embedded` con `backend=`/`dim=`/`role=`/`vec=<len|null>`, `hippocampus.ready` con `embeddingsReady=`/`backend=`/`llm=`, `hippocampus.recalled` con `purpose=`/`t1=`/`t2=`/`t3=`/`backend=`/`tok=` sin texto crudo de query ni memorias) y errores (`*.error`), formateando `llm.item` de forma agnóstica (`key[index]`, `tool`, `aim`, o resumen seguro de claves/escalares sin URLs/`imageDataUrl`/`actionHash`), omitiendo siempre `imageDataUrl` y `actionHash` en `brain.completed` y dejando intacto sin texto/PII el tracking GA4 en `funnel-tracker.mts`.
- **Funnel GA4 pasivo (`funnel-tracker.mts`)**: Cuando `__NHIKO_TRACKING_BUILD_CONFIG__` tiene `endpoint` y `token` (`NHIKO_TRACKING_ENDPOINT` + `NHIKO_TRACKING_TOKEN_MV3` en `scripts/build.mjs`), mapea pasivamente las señales del bus al embudo de cada petición (`nhiko_req_received` → `nhiko_req_routed` → `nhiko_req_planned` → `nhiko_req_confirmation` → `nhiko_req_step_executed` → `nhiko_req_completed`/`nhiko_req_failed`/`nhiko_req_cancelled` + `kind: "error"`) correlacionadas por `request_id` y `step_index`, derivando `nhiko_req_routed` (`brain_woken`) en `llm.fields` tanto del esquema unificado `brainAim -> speech -> pipMode` como del booleano legacy `brain` (reiniciando el cursor con `resetFunnelCursor()` cuando `!brainWoken`), soportando planes en lote (`task-planner.commit`) y en streaming (`task-planner.enqueue`, emitiendo `nhiko_req_planned` exactamente una vez por `taskId` mediante `FunnelCursor.plannedTaskId` reiniciado en `resetFunnelCursor()`), extrayendo únicamente `hostname` sin PII ni textos libres y enviando lotes (máx. 10 eventos / 10 s, estado en `WeakMap`) a `POST /trackEvents` con `surface` diferenciado (`extension_offscreen` / `extension_engine` / `extension_pages`).

